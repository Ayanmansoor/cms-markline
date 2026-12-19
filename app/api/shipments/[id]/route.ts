import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth/require-admin'
import { cookies } from 'next/headers'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { createClient } from '@supabase/supabase-js'
import { parseImageUrl } from '@/lib/utils'
import { shiprocketFetch } from '@/lib/shiprocket'
import { syncOrderStatusFromShipment } from '@/lib/orderFlow'
import {
  SHIPMENT_STATUSES,
  PICKUP_STATUSES,
  checkForwardStatusChange,
  checkReversePickupChange,
  forwardShipmentRank,
  isPickupStatus,
  reverseShipmentStatusFor,
} from '@/lib/orderRules'

const ALLOWED_SHIPMENT_STATUSES: readonly string[] = SHIPMENT_STATUSES

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const supabase = await createServerClient()
    const { id } = await params

    const { data: s, error } = await supabase
      .from('shipments')
      .select('*, order:orders(*, address(*), order_items(*, product(*, product_variants(id, image_url)))), warehouse:warehouses(*)')
      .eq('id', parseInt(id))
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 404 })
    }

    // Retrieve customer metadata from auth
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    let customerEmail = 'N/A'
    let customerName = 'Guest Customer'

    if (serviceRoleKey && s.order?.user_id) {
      try {
        const supabaseAdmin = createClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
          serviceRoleKey,
          {
            auth: {
              autoRefreshToken: false,
              persistSession: false
            }
          }
        )
        const { data: authUser } = await supabaseAdmin.auth.admin.getUserById(s.order.user_id)
        if (authUser?.user) {
          customerEmail = authUser.user.email || 'N/A'
          customerName = authUser.user.user_metadata?.full_name || authUser.user.user_metadata?.name || 'Customer'
        }
      } catch (err) {
        console.error(`[Shipment ${s.id}] Could not read the customer account:`, err instanceof Error ? err.message : 'unknown error')
      }
    }

    if (customerName === 'Guest Customer' && s.order?.address?.recipientName) {
      customerName = s.order.address.recipientName
    }

    const orderItems = (s.order?.order_items || []).map((oi: any) => {
      let rawImage = oi.product?.image_url || oi.product?.image || oi.image_url || null

      if (!rawImage && oi.variant_id && oi.product?.product_variants) {
        const variant = oi.product.product_variants.find((v: any) => v.id === oi.variant_id)
        if (variant?.image_url) {
          rawImage = variant.image_url
        }
      }

      if (!rawImage && oi.product?.product_variants?.[0]?.image_url) {
        rawImage = oi.product.product_variants[0].image_url
      }

      const productImage = parseImageUrl(rawImage)

      return {
        id: oi.id,
        productName: oi.product?.name || 'Unknown Product',
        productImage,
        variantId: oi.variant_id,
        sku: oi.sku || null,
        color: oi.color || null,
        size: oi.size || null,
        quantity: oi.quantity,
        unitPrice: oi.unit_price,
        finalPrice: oi.final_price
      }
    })

    const date = s.created_at ? new Date(s.created_at).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    }) : 'N/A'

    let shiprocketOrderDetails: any = null
    if (s.shiprocket_order_id) {
      try {
        const srRes = await shiprocketFetch(`/orders/show/${encodeURIComponent(s.shiprocket_order_id)}`)
        if (srRes.ok) {
          const srData = await srRes.json()
          shiprocketOrderDetails = srData.data || null
        } else {
          console.error(`[Shipment ${s.id}] Shiprocket order details answered HTTP ${srRes.status}`)
        }
      } catch (err: any) {
        console.error(`[Shipment ${s.id}] Could not fetch Shiprocket order details:`, err?.message || 'unknown error')
      }
    }

    // Resolve warehouse fallback if missing
    let warehouseData = s.warehouse
    if (!warehouseData && (s.warehouse_id || s.order?.warehouse_id)) {
      const whId = s.warehouse_id || s.order?.warehouse_id
      const { data: wh } = await supabase
        .from('warehouses')
        .select('*')
        .eq('id', whId)
        .maybeSingle()
      warehouseData = wh
    }
    if (!warehouseData) {
      const { data: wh } = await supabase
        .from('warehouses')
        .select('*')
        .eq('is_default', true)
        .maybeSingle()
      warehouseData = wh
    }
    if (!warehouseData) {
      const { data: wh } = await supabase
        .from('warehouses')
        .select('*')
        .limit(1)
        .maybeSingle()
      warehouseData = wh
    }

    const addr = s.order?.address
    const deliveryPincode = addr?.pin_code || addr?.pincode || addr?.postal_code || addr?.postalCode || ''
    const recipientName = addr?.recipientName || addr?.recipient_name || customerName || 'Customer'
    const recipientPhone = addr?.recipientPhone || addr?.phone || 'N/A'
    const shippingAddressStr = addr
      ? `${recipientName}, ${addr.full_address || addr.address_line_1 || ''}, ${addr.city || ''}, ${addr.state_name || addr.state || ''} - ${deliveryPincode}`
      : 'No Address'

    const payload = {
      id: s.id,
      created_at: s.created_at,
      updated_at: s.updated_at,
      date,
      orderId: s.order_id,
      displayOrderId: s.order?.id ? `#ORD-${s.order.id.slice(0, 8).toUpperCase()}` : 'N/A',
      shiprocketOrderDetails,
      customerName,
      customerEmail,
      recipientPhone,
      shippingAddress: shippingAddressStr,
      warehouseId: s.warehouse_id || warehouseData?.id,
      warehouse: warehouseData ? {
        id: warehouseData.id,
        name: warehouseData.name,
        pincode: String(warehouseData.pincode || warehouseData.pin_code || ''),
        city: warehouseData.city || '',
        state: warehouseData.state || '',
        address: `${warehouseData.address_line_1 || ''}, ${warehouseData.address_line_2 || ''}`.trim()
      } : null,
      parentShipmentId: s.parent_shipment_id,
      shipmentType: s.shipment_type,
      provider: s.provider,
      shipmentStatus: s.shipment_status,
      pickupStatus: s.pickup_status,
      courierName: s.courier_name,
      courierId: s.courier_id,
      trackingNumber: s.tracking_number,
      trackingUrl: s.tracking_url,
      awbCode: s.awb_code,
      shiprocketOrderId: s.shiprocket_order_id,
      shipmentId: s.shipment_id,
      shippingLabelUrl: s.shipping_label_url,
      manifestUrl: s.manifest_url,
      invoiceUrl: s.invoice_url,
      weight: s.weight,
      length: s.length,
      breadth: s.breadth,
      height: s.height,
      pickupRequestedAt: s.pickup_requested_at,
      pickupScheduledAt: s.pickup_scheduled_at,
      pickedUpAt: s.picked_up_at,
      inTransitAt: s.in_transit_at,
      outForDeliveryAt: s.out_for_delivery_at,
      deliveredAt: s.delivered_at,
      cancelledAt: s.cancelled_at,
      lastTrackingUpdate: s.last_tracking_update,
      trackingResponse: s.tracking_response,
      failureReason: s.failure_reason,
      remarks: s.remarks,
      order: {
        paymentStatus: s.order?.payment_status,
        paymentMethod: s.order?.payment_method,
        orderMode: s.order?.order_mode || null,
        subtotal: s.order?.subtotal,
        discountAmount: s.order?.discount_amount,
        shippingCharge: s.order?.shipping_charge,
        taxAmount: s.order?.tax_amount,
        grandTotal: s.order?.grand_total,
        fulfillmentStatus: s.order?.fulfillment_status,
        items: orderItems,
        address: addr ? {
          id: addr.id,
          recipientName,
          recipientPhone,
          fullAddress: addr.full_address || addr.address_line_1 || '',
          city: addr.city || '',
          state: addr.state_name || addr.state || '',
          pincode: String(deliveryPincode),
          pin_code: String(deliveryPincode)
        } : null
      }
    }

    return NextResponse.json({ success: true, shipment: payload })
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 })
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const supabase = auth.supabase
    const { id } = await params
    const body = await request.json()

    if (body.shipmentStatus !== undefined && !ALLOWED_SHIPMENT_STATUSES.includes(body.shipmentStatus)) {
      return NextResponse.json({ error: `Invalid shipmentStatus. Allowed: ${ALLOWED_SHIPMENT_STATUSES.join(', ')}` }, { status: 400 })
    }
    if (body.pickupStatus !== undefined && !isPickupStatus(body.pickupStatus)) {
      return NextResponse.json({ error: `Invalid pickupStatus. Allowed: ${PICKUP_STATUSES.join(', ')}` }, { status: 400 })
    }

    // Fetch existing shipment first to verify and compare status
    const { data: existing, error: getErr } = await supabase
      .from('shipments')
      .select('*')
      .eq('id', parseInt(id))
      .single()

    if (getErr) {
      return NextResponse.json({ error: 'Shipment not found' }, { status: 404 })
    }

    // A forward shipment is cancelled together with its order (Shiprocket, stock, refund, email).
    if (body.shipmentStatus === 'Cancelled' && existing.shipment_type === 'Forward' && existing.shipment_status !== 'Cancelled') {
      return NextResponse.json({ error: 'Use Cancel order on the order page' }, { status: 400 })
    }

    // A forward shipment may not go back to an earlier step, and Delivered is final.
    if (body.shipmentStatus !== undefined && existing.shipment_type === 'Forward') {
      const change = checkForwardStatusChange(existing.shipment_status, body.shipmentStatus)
      if (!change.ok) {
        return NextResponse.json({ error: change.reason }, { status: 400 })
      }
    }

    const shipmentStatusChanges = body.shipmentStatus !== undefined && body.shipmentStatus !== existing.shipment_status
    const pickupStatusChanges = body.pickupStatus !== undefined && body.pickupStatus !== existing.pickup_status

    // No route creates replacements yet, so their status is not changed by hand.
    if (existing.shipment_type === 'Replacement' && (shipmentStatusChanges || pickupStatusChanges)) {
      return NextResponse.json({ error: 'Replacements are not supported yet. Their status cannot be changed here.' }, { status: 400 })
    }

    // A return moves only through pickup_status; the server keeps shipment_status in step with it.
    const isReversePickupChange = existing.shipment_type === 'Reverse' && pickupStatusChanges
    if (existing.shipment_type === 'Reverse') {
      if (shipmentStatusChanges) {
        return NextResponse.json({ error: 'For a return, change the Pickup Status. The shipment status follows it.' }, { status: 400 })
      }
      if (isReversePickupChange) {
        const change = checkReversePickupChange(existing.pickup_status, body.pickupStatus)
        if (!change.ok) {
          return NextResponse.json({ error: change.reason }, { status: 400 })
        }
      }
    }

    const updates: any = {
      updated_at: new Date().toISOString()
    }

    // Set simple columns if present in request
    if (body.warehouseId !== undefined) updates.warehouse_id = body.warehouseId ? parseInt(body.warehouseId) : null
    if (body.courierName !== undefined) updates.courier_name = body.courierName || null
    if (body.courierId !== undefined) updates.courier_id = body.courierId ? parseInt(body.courierId) : null
    if (body.trackingNumber !== undefined) updates.tracking_number = body.trackingNumber || null
    if (body.trackingUrl !== undefined) updates.tracking_url = body.trackingUrl || null
    if (body.awbCode !== undefined) updates.awb_code = body.awbCode || null
    if (body.shippingLabelUrl !== undefined) updates.shipping_label_url = body.shippingLabelUrl || null
    if (body.manifestUrl !== undefined) updates.manifest_url = body.manifestUrl || null
    if (body.invoiceUrl !== undefined) updates.invoice_url = body.invoiceUrl || null
    if (body.weight !== undefined) updates.weight = body.weight ? parseFloat(body.weight) : null
    if (body.length !== undefined) updates.length = body.length ? parseFloat(body.length) : null
    if (body.breadth !== undefined) updates.breadth = body.breadth ? parseFloat(body.breadth) : null
    if (body.height !== undefined) updates.height = body.height ? parseFloat(body.height) : null
    if (body.remarks !== undefined) updates.remarks = body.remarks || null
    if (body.failureReason !== undefined) updates.failure_reason = body.failureReason || null

    // Manage shipment_status changes & update corresponding timestamps
    if (body.shipmentStatus !== undefined && body.shipmentStatus !== existing.shipment_status) {
      updates.shipment_status = body.shipmentStatus
      const now = new Date().toISOString()
      
      if (body.shipmentStatus === 'AWB Generated') {
        // Automatically set AWB / label defaults if needed
      } else if (body.shipmentStatus === 'Pickup Scheduled') {
        updates.pickup_scheduled_at = now
      } else if (body.shipmentStatus === 'Picked Up') {
        updates.picked_up_at = now
      } else if (body.shipmentStatus === 'In Transit') {
        updates.in_transit_at = now
      } else if (body.shipmentStatus === 'Out For Delivery') {
        updates.out_for_delivery_at = now
      } else if (body.shipmentStatus === 'Delivered') {
        updates.delivered_at = now
      } else if (body.shipmentStatus === 'Cancelled') {
        updates.cancelled_at = now
      }
    }

    // Forward shipments: keep pickup_status in step with a manual shipment_status change
    // (allowed pickup_status values: Pending, Scheduled, Pickup Requested, Picked Up, In Transit,
    // Delivered to Warehouse, Cancelled, Failed).
    if (updates.shipment_status && existing.shipment_type === 'Forward' && body.pickupStatus === undefined) {
      if (updates.shipment_status === 'Pickup Scheduled') {
        updates.pickup_status = 'Scheduled'
      } else if (forwardShipmentRank(updates.shipment_status) >= forwardShipmentRank('Picked Up') && existing.pickup_status !== 'Picked Up') {
        updates.pickup_status = 'Picked Up'
        if (!existing.picked_up_at && !updates.picked_up_at) updates.picked_up_at = new Date().toISOString()
      }
    }

    // Return (Reverse) shipments: set the dates of the new pickup step and keep shipment_status in step.
    if (isReversePickupChange) {
      const now = new Date().toISOString()
      const mapped = reverseShipmentStatusFor(body.pickupStatus)
      if (mapped && mapped !== existing.shipment_status) updates.shipment_status = mapped
      if (body.pickupStatus === 'Scheduled') {
        updates.pickup_scheduled_at = now
      } else if (body.pickupStatus === 'Picked Up' && !existing.picked_up_at) {
        updates.picked_up_at = now
      } else if (body.pickupStatus === 'In Transit' && !existing.in_transit_at) {
        updates.in_transit_at = now
      } else if (body.pickupStatus === 'Delivered to Warehouse' && !existing.delivered_at) {
        updates.delivered_at = now
      }
    }

    // Manage pickup_status changes
    if (body.pickupStatus !== undefined) {
      updates.pickup_status = body.pickupStatus
      if (body.pickupStatus === 'Pickup Requested' && !existing.pickup_requested_at) {
        updates.pickup_requested_at = new Date().toISOString()
      }
    }

    let updateQuery = supabase
      .from('shipments')
      .update(updates)
      .eq('id', parseInt(id))
    // A return's pickup step is changed only if nobody changed it since we read it.
    if (isReversePickupChange) {
      updateQuery = existing.pickup_status === null || existing.pickup_status === undefined
        ? updateQuery.is('pickup_status', null)
        : updateQuery.eq('pickup_status', existing.pickup_status)
    }
    const { data: updated, error: updateErr } = await updateQuery
      .select()
      .single()

    if (updateErr) {
      if (isReversePickupChange && updateErr.code === 'PGRST116') {
        return NextResponse.json({ error: 'This return was changed by someone else. Reload the page and try again.' }, { status: 409 })
      }
      return NextResponse.json({ error: updateErr.message }, { status: 400 })
    }

    // Move the order (Shipped / Delivered) and email the customer, once, when the status really changed.
    let orderStatus: string | undefined
    if (body.shipmentStatus !== undefined) {
      const synced = await syncOrderStatusFromShipment(supabase, updated)
      if (synced.changed) orderStatus = synced.to
    }

    return NextResponse.json({ success: true, shipment: updated, ...(orderStatus ? { orderStatus } : {}) })
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 })
  }
}
