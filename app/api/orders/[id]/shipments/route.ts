import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth/require-admin'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { createClient } from '@supabase/supabase-js'
import { shiprocketFetch } from '@/lib/shiprocket'
import { fulfillmentRank, isCodOrder, shiprocketErrorText } from '@/lib/orderFlow'
import { isCancelledStatus, latestDeliveredForward, returnEligibility } from '@/lib/orderRules'
import { normalizeWarehousePhone, warehouseRowProblems } from '@/lib/warehouseValidation'

async function getSupabaseClient() {
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (serviceRoleKey) {
    return createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      serviceRoleKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false
        }
      }
    )
  }
  return await createServerClient()
}

// Orders whose shipment is being created right now (stops two clicks racing past the duplicate check).
const creating = new Set<string>()

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

/** 10-digit Indian mobile number from what the customer typed, or null when it is not one. */
function normalizePhone(raw: unknown): string | null {
  let digits = String(raw ?? '').replace(/\D/g, '')
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2)
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1)
  return /^[6-9]\d{9}$/.test(digits) ? digits : null
}

function normalizeEmail(raw: unknown): string | null {
  const email = String(raw ?? '').trim()
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null
}

function formatAddress(addr: string): string {
  if (!addr) return 'Bldg 1, Main Road';
  if (/\d/.test(addr)) {
    return addr;
  }
  return 'Flat No. 1, ' + addr;
}



export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const { id: orderId } = await params
    const supabase = await getSupabaseClient()
    const { data: shipments, error } = await supabase
      .from('shipments')
      .select('*')
      .eq('order_id', orderId)
      .order('created_at', { ascending: false })
    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
    return NextResponse.json({ success: true, shipments: shipments || [] })
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 })
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const { id: orderId } = await params
    if (creating.has(orderId)) {
      return NextResponse.json({ error: 'A shipment is already being created for this order. Please wait.' }, { status: 409 })
    }
    creating.add(orderId)
    try {
    const supabase = await getSupabaseClient()
    const body = await request.json()
    const { shipmentType = 'Forward', weight, length, breadth, height, remarks, pickupDate, parentShipmentId, warehouseId } = body

    const { data: order, error: orderErr } = await supabase
      .from('orders')
      .select('*, address(*), order_items(*, product(id, name, slug))')
      .eq('id', orderId)
      .single()

    if (orderErr || !order) return NextResponse.json({ error: 'Order not found', details: orderErr || null }, { status: 404 })

    if (shipmentType !== 'Forward' && shipmentType !== 'Reverse') {
      return NextResponse.json({ error: 'shipmentType must be Forward or Reverse' }, { status: 400 })
    }

    const isCod = isCodOrder(order)
    if (shipmentType === 'Forward') {
      if (order.fulfillment_status === 'Cancelled') {
        return NextResponse.json({ error: 'This order is cancelled. A shipment cannot be created.' }, { status: 400 })
      }
      if (fulfillmentRank(order.fulfillment_status) < fulfillmentRank('Confirmed')) {
        return NextResponse.json({ error: 'Approve the order before creating a shipment.' }, { status: 400 })
      }
      const payment = String(order.payment_status || 'PENDING').toUpperCase()
      if (!isCod && payment !== 'PAID') {
        return NextResponse.json({ error: `This online order is not paid (payment status ${payment}). A shipment cannot be created until payment is confirmed.` }, { status: 400 })
      }

      const { data: existing, error: existingErr } = await supabase
        .from('shipments')
        .select('id, shipment_status')
        .eq('order_id', orderId)
        .eq('shipment_type', 'Forward')
      if (existingErr) {
        return NextResponse.json({ error: 'Could not check existing shipments. Please try again.' }, { status: 500 })
      }
      const active = (existing || []).find((s: any) => !isCancelledStatus(s.shipment_status))
      if (active) {
        return NextResponse.json({ error: `This order already has an active shipment (#SHP-${active.id}). Cancel it first if you need to create a new one.` }, { status: 409 })
      }
    }

    // Return (whole order): the order and its forward shipment must be delivered, inside the return
    // window, with no other active return. Checked before any Shiprocket call.
    let reverseParent: any = null
    if (shipmentType === 'Reverse') {
      const { data: orderShipments, error: shipErr } = await supabase
        .from('shipments')
        .select('id, shipment_type, shipment_status, pickup_status, delivered_at, warehouse_id, created_at')
        .eq('order_id', orderId)
      if (shipErr) {
        return NextResponse.json({ error: 'Could not check existing shipments. Please try again.' }, { status: 500 })
      }
      const list = orderShipments || []
      if (parentShipmentId !== undefined && parentShipmentId !== null && parentShipmentId !== '') {
        reverseParent = list.find((s: any) => String(s.id) === String(parentShipmentId)) || null
        if (!reverseParent || reverseParent.shipment_type !== 'Forward') {
          return NextResponse.json({ error: 'parentShipmentId must be a forward shipment of this order.' }, { status: 400 })
        }
      } else {
        reverseParent = latestDeliveredForward(list)
      }
      const eligibility = returnEligibility(order, reverseParent, list.filter((s: any) => s.shipment_type === 'Reverse'), Date.now())
      if (!eligibility.ok) {
        return NextResponse.json({ error: eligibility.reason, code: eligibility.code }, { status: eligibility.code === 'ACTIVE_RETURN' ? 409 : 400 })
      }
    }

    let warehouse: any = null
    if (shipmentType === 'Reverse') {
      // A return goes to the warehouse chosen for it, else to the one the parcel was shipped from.
      if (warehouseId !== undefined && warehouseId !== null && warehouseId !== '') {
        if (!/^\d+$/.test(String(warehouseId))) {
          return NextResponse.json({ error: 'warehouseId must be a warehouse id.' }, { status: 400 })
        }
        const { data: wh } = await supabase.from('warehouses').select('*').eq('id', Number(warehouseId)).maybeSingle()
        if (!wh) return NextResponse.json({ error: 'The chosen warehouse was not found.' }, { status: 400 })
        warehouse = wh
      } else if (reverseParent?.warehouse_id) {
        const { data: wh } = await supabase.from('warehouses').select('*').eq('id', reverseParent.warehouse_id).maybeSingle()
        warehouse = wh
      }
    }
    if (!warehouse && order.warehouse_id) {
      const { data: wh } = await supabase.from('warehouses').select('*').eq('id', order.warehouse_id).single()
      warehouse = wh
    }
    if (!warehouse) {
      const { data: wh } = await supabase.from('warehouses').select('*').eq('is_default', true).single()
      warehouse = wh
    }
    if (!warehouse) {
      return NextResponse.json({ error: 'No warehouse found. Assign a warehouse to the order or create a default warehouse in Settings.' }, { status: 400 })
    }
    // Shiprocket needs a real pickup contact; nothing is made up. Checked before any Shiprocket call.
    const warehouseProblem = warehouseRowProblems(warehouse)[0]
    if (warehouseProblem) {
      return NextResponse.json({
        error: `Warehouse "${warehouse.name || warehouse.id}" cannot be used for Shiprocket: ${warehouseProblem.message}. Fix it in Settings > Warehouses.`,
        field: warehouseProblem.field
      }, { status: 400 })
    }
    const warehousePhone = normalizeWarehousePhone(warehouse.phone) as string
    const warehouseEmail = String(warehouse.email).trim()

    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    let customerEmail: string | null = normalizeEmail(order.customer_email)
    let customerName = order.address?.recipientName || 'Customer'

    if (serviceRoleKey && order.user_id) {
      try {
        const supabaseAdmin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } })
        const { data: userData } = await supabaseAdmin.auth.admin.getUserById(order.user_id)
        if (userData?.user) {
          customerEmail = customerEmail || normalizeEmail(userData.user.email)
          const meta = userData.user.user_metadata
          customerName = meta?.full_name || meta?.name || customerName
        }
      } catch (_) { }
    }

    const addr = order.address
    const customerPhone = normalizePhone(addr?.recipientPhone)
    const missing: string[] = []
    if (!customerEmail) missing.push('a valid customer email (none on the order or the customer account)')
    if (!customerPhone) missing.push('a valid 10-digit mobile number in the delivery address')
    if (missing.length > 0) {
      return NextResponse.json({ error: `Cannot create the shipment: the order needs ${missing.join(' and ')}. Fix it and try again.` }, { status: 400 })
    }
    const nameParts = customerName.trim().split(' ')
    const firstName = nameParts[0] || 'Customer'
    const lastName = nameParts.slice(1).join(' ') || ''

    // Items go to Shiprocket at the price the customer actually pays per unit (GST included).
    // Everything else the customer got off (coupon, online-payment discount, rounding) is sent as
    // one order-level total_discount, worked out so that
    //   sub_total - total_discount + shipping_charges = grand_total
    // which is the amount Shiprocket collects for a COD order.
    const orderItems = (order.order_items || []).map((item: any) => ({
      name: item.product?.name || 'Markline Product',
      sku: `MKL-${item.product_id}-${item.variant_id || 'VAR'}`,
      units: item.quantity,
      selling_price: parseFloat(item.unit_price || '0'),
      discount: '',
      tax: '',
      hsn: ''
    }))
    const sumItems = () => round2(orderItems.reduce((sum: number, it: any) => sum + it.selling_price * Number(it.units || 0), 0))
    let itemsTotal = sumItems()
    const shippingCharges = round2(parseFloat(order.shipping_charge || '0') || 0)
    const grandTotal = round2(parseFloat(order.grand_total || '0') || 0)
    // Older orders had GST added ON TOP of the price, so the saved total is bigger than items + shipping.
    // Shiprocket must still collect exactly grand_total, so that extra (the GST) is spread over the
    // item prices. Anything above 30% of the items is not GST and is refused as wrong data.
    const extraOnTop = round2(grandTotal - (itemsTotal + shippingCharges))
    if (shipmentType === 'Forward' && extraOnTop > 0 && itemsTotal > 0 && extraOnTop <= itemsTotal * 0.3) {
      const factor = (itemsTotal + extraOnTop) / itemsTotal
      for (const it of orderItems) it.selling_price = round2(it.selling_price * factor)
      // leftover paise from rounding go on the last line, so the total matches exactly
      const last = orderItems[orderItems.length - 1]
      const leftover = round2(grandTotal - shippingCharges - sumItems())
      if (last && Number(last.units) > 0) last.selling_price = round2(last.selling_price + leftover / Number(last.units))
      itemsTotal = sumItems()
    }
    const orderDiscount = Math.max(0, round2(itemsTotal + shippingCharges - grandTotal)) || (Math.abs(itemsTotal + shippingCharges - grandTotal) < 0.05 ? 0 : round2(itemsTotal + shippingCharges - grandTotal))
    if (shipmentType === 'Forward') {
      if (orderItems.length === 0 || itemsTotal <= 0 || grandTotal <= 0) {
        return NextResponse.json({ error: 'The order has no priced items or no total, so the amount for Shiprocket cannot be worked out.' }, { status: 400 })
      }
      if (orderDiscount < 0) {
        return NextResponse.json({ error: `The order totals do not add up (items ${itemsTotal} + shipping ${shippingCharges} is less than the order total ${grandTotal}). Check the order amounts before shipping.` }, { status: 400 })
      }
    }

    const isReturn = shipmentType === 'Reverse' ? 1 : 0
    const orderId8 = orderId.slice(0, 8).toUpperCase()
    const shiprocketOrderId = `MKL-${orderId8}-${isReturn ? 'RTN' : 'FWD'}-${Date.now().toString().slice(-6)}`

    // Clean and obtain the pickup location nickname
    const pickupLocationNickname = warehouse.name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 36) || 'MarklineWarehouse'

    // Automatically register this pickup location in Shiprocket first (ignore error if already exists)
    try {
      const addPickupPayload = {
        pickup_location: pickupLocationNickname,
        name: warehouse.contact_person || 'Markline Warehouse',
        email: warehouseEmail,
        phone: Number(warehousePhone),
        address: formatAddress(warehouse.address_line_1),
        address_2: warehouse.address_line_2 || '',
        city: warehouse.city,
        state: warehouse.state,
        country: 'India',
        pin_code: parseInt(warehouse.pincode || '0')
      }
      const pickupRes = await shiprocketFetch('/settings/company/addpickup', {
        method: 'POST',
        body: JSON.stringify(addPickupPayload)
      })
      if (!pickupRes.ok) {
        // Usually "already exists"; order creation below reports a real pickup problem.
        console.log(`[Create Shipment] Order ${orderId}: addpickup answered HTTP ${pickupRes.status}`)
      }
    } catch (err) {
      console.error(`[Create Shipment] Order ${orderId}: addpickup failed:`, err instanceof Error ? err.message : 'unknown error')
    }

    let shiprocketPayload: any = {}
    let endpointPath = '/orders/create/adhoc'

    if (isReturn) {
      endpointPath = '/orders/create/return'
      const returnItems = (order.order_items || []).map((item: any) => ({
        name: item.product?.name || 'shoes',
        qc_enable: true,
        qc_product_name: item.product?.name || 'shoes',
        sku: `MKL-${item.product_id}-${item.variant_id || 'VAR'}`,
        units: item.quantity,
        selling_price: parseFloat(item.unit_price || '0'),
        discount: parseFloat(item.discount_amount || '0') || 0,
        qc_brand: 'Markline'
      }))

      shiprocketPayload = {
        order_id: shiprocketOrderId,
        order_date: new Date().toISOString().replace('T', ' ').slice(0, 10),
        pickup_customer_name: firstName,
        pickup_last_name: lastName || '.',
        pickup_address: formatAddress(addr?.full_address || addr?.address_line_1 || ''),
        pickup_address_2: addr?.address_line_2 || '',
        pickup_city: addr?.city || '',
        pickup_state: addr?.state_name || addr?.state || '',
        pickup_country: 'India',
        pickup_pincode: parseInt(addr?.pin_code || addr?.pincode || '0'),
        pickup_email: customerEmail,
        pickup_phone: customerPhone,
        pickup_isd_code: '91',
        shipping_customer_name: warehouse.contact_person || 'Warehouse',
        shipping_last_name: '',
        shipping_address: formatAddress(warehouse.address_line_1),
        shipping_address_2: warehouse.address_line_2 || '',
        shipping_city: warehouse.city,
        shipping_country: 'India',
        shipping_pincode: parseInt(warehouse.pincode || '0'),
        shipping_state: warehouse.state,
        shipping_email: warehouseEmail,
        shipping_isd_code: '91',
        shipping_phone: warehousePhone,
        order_items: returnItems,
        payment_method: 'PREPAID',
        total_discount: '0',
        sub_total: parseFloat(order.subtotal || '0'),
        length: parseFloat(length || '10'),
        breadth: parseFloat(breadth || '10'),
        height: parseFloat(height || '10'),
        weight: parseFloat(weight || '0.5')
      }
    } else {
      shiprocketPayload = {
        order_id: shiprocketOrderId,
        order_date: new Date().toISOString().replace('T', ' ').slice(0, 16),
        pickup_location: pickupLocationNickname,
        comment: remarks || '',
        billing_customer_name: firstName,
        billing_last_name: lastName || '.',
        billing_address: formatAddress(addr?.full_address || addr?.address_line_1 || ''),
        billing_address_2: addr?.address_line_2 || '',
        billing_city: addr?.city || '',
        billing_pincode: String(addr?.pin_code || addr?.pincode || '0'),
        billing_state: addr?.state_name || addr?.state || '',
        billing_country: 'India',
        billing_email: customerEmail,
        billing_phone: customerPhone,
        shipping_is_billing: true,
        shipping_customer_name: firstName,
        shipping_last_name: lastName || '.',
        shipping_address: formatAddress(addr?.full_address || addr?.address_line_1 || ''),
        shipping_address_2: addr?.address_line_2 || '',
        shipping_city: addr?.city || '',
        shipping_pincode: String(addr?.pin_code || addr?.pincode || '0'),
        shipping_state: addr?.state_name || addr?.state || '',
        shipping_country: 'India',
        shipping_email: customerEmail,
        shipping_phone: customerPhone,
        order_items: orderItems,
        payment_method: isCod ? 'COD' : 'Prepaid',
        shipping_charges: shippingCharges,
        giftwrap_charges: 0, transaction_charges: 0,
        total_discount: orderDiscount,
        sub_total: itemsTotal,
        length: parseFloat(length || '10'),
        breadth: parseFloat(breadth || '10'),
        height: parseFloat(height || '10'),
        weight: parseFloat(weight || '0.5'),
        is_return: 0
      }
    }

    const shiprocketRes = await shiprocketFetch(endpointPath, {
      method: 'POST',
      body: JSON.stringify(shiprocketPayload)
    })

    const shiprocketData = await shiprocketRes.json().catch(() => ({}))
    console.log(`[Create Shipment] Order ${orderId}: Shiprocket ${endpointPath} answered HTTP ${shiprocketRes.status}, order ${shiprocketData?.order_id ?? '-'}, shipment ${shiprocketData?.shipment_id ?? '-'}`)

    let errorMessage = shiprocketData.message || 'Shiprocket order creation failed'
    if (shiprocketData.errors && typeof shiprocketData.errors === 'object') {
      const errList = Object.entries(shiprocketData.errors).map(([field, errs]: [string, any]) => {
        const msg = Array.isArray(errs) ? errs.join(', ') : String(errs)
        return `${field}: ${msg}`
      })
      if (errList.length > 0) {
        errorMessage = `${errorMessage} (${errList.join('; ')})`
      }
    }

    const isFailureResponse = !shiprocketRes.ok ||
      !shiprocketData.order_id ||
      shiprocketData.status_code === 0 ||
      (typeof shiprocketData.message === 'string' && shiprocketData.message.toLowerCase().includes('wrong pickup location'))

    if (isFailureResponse) {
      console.error(`[Create Shipment] Order ${orderId}: Shiprocket refused: ${shiprocketErrorText(shiprocketData, 'no message').slice(0, 200)}`)
      if (shiprocketRes.status === 401 || shiprocketRes.status === 498) {
        errorMessage = `Shiprocket refused the login token (HTTP ${shiprocketRes.status}) even after signing in again. Check the Shiprocket API user and password in the CMS settings.`
      } else if (!shiprocketData.message && !shiprocketRes.ok) {
        errorMessage = `Shiprocket order creation failed (HTTP ${shiprocketRes.status})`
      }
      return NextResponse.json({ error: errorMessage, details: shiprocketData }, { status: 400 })
    }

    const shipmentRow: any = {
      order_id: orderId,
      warehouse_id: warehouse.id,
      parent_shipment_id: reverseParent ? reverseParent.id : (parentShipmentId ? parseInt(parentShipmentId) : null),
      shipment_type: shipmentType,
      provider: 'Shiprocket',
      shipment_status: 'Pending',
      pickup_status: 'Pending',
      pickup_scheduled_at: pickupDate ? new Date(pickupDate).toISOString() : null,
      shiprocket_order_id: String(shiprocketData.order_id || shiprocketOrderId),
      shipment_id: shiprocketData.shipment_id ? String(shiprocketData.shipment_id) : null,
      awb_code: shiprocketData.awb_code || null,
      tracking_number: shiprocketData.awb_code || null,
      tracking_url: shiprocketData.awb_code ? `https://shiprocket.co/tracking/${shiprocketData.awb_code}` : null,
      courier_name: shiprocketData.courier_name || null,
      courier_id: shiprocketData.courier_company_id ? parseInt(shiprocketData.courier_company_id) : null,
      weight: parseFloat(weight || '0') || null,
      length: parseFloat(length || '0') || null,
      breadth: parseFloat(breadth || '0') || null,
      height: parseFloat(height || '0') || null,
      remarks: remarks || null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    }

    const { data: savedShipment, error: saveErr } = await supabase.from('shipments').insert(shipmentRow).select().single()

    if (saveErr) {
      return NextResponse.json({ success: true, warning: `Shiprocket order created (${shiprocketData.order_id}) but DB save failed: ${saveErr.message}`, shiprocketData }, { status: 207 })
    }

    return NextResponse.json({ success: true, shipment: savedShipment, shiprocketData }, { status: 201 })
    } finally {
      creating.delete(orderId)
    }
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 })
  }
}