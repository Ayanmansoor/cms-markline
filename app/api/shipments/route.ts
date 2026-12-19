import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth/require-admin'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { createClient } from '@supabase/supabase-js'
import { PICKUP_STATUSES, SHIPMENT_STATUSES, SHIPMENT_TYPES, isPickupStatus, isShipmentStatus, isShipmentType } from '@/lib/orderRules'

export async function GET(request: Request) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const { searchParams } = new URL(request.url)
    const page = searchParams.get('page') ? parseInt(searchParams.get('page')!) : 1
    const limit = searchParams.get('limit') ? parseInt(searchParams.get('limit')!) : 10
    const statusFilter = searchParams.get('status') || 'all'
    const typeFilter = searchParams.get('type') || 'all'
    const pickupFilter = searchParams.get('pickupStatus') || 'all'
    const providerFilter = searchParams.get('provider') || 'all'
    const query = searchParams.get('q') || ''
    
    if (statusFilter !== 'all' && !isShipmentStatus(statusFilter)) {
      return NextResponse.json({ error: `Invalid status filter. Allowed: ${SHIPMENT_STATUSES.join(', ')}` }, { status: 400 })
    }
    if (typeFilter !== 'all' && !isShipmentType(typeFilter)) {
      return NextResponse.json({ error: `Invalid type filter. Allowed: ${SHIPMENT_TYPES.join(', ')}` }, { status: 400 })
    }
    if (pickupFilter !== 'all' && !isPickupStatus(pickupFilter)) {
      return NextResponse.json({ error: `Invalid pickupStatus filter. Allowed: ${PICKUP_STATUSES.join(', ')}` }, { status: 400 })
    }

    const from = (page - 1) * limit
    const to = from + limit - 1

    const supabase = await createServerClient()

    // Query shipments
    let dbQuery = supabase
      .from('shipments')
      .select('*, order:orders(*, address(*)), warehouse:warehouses(name, city, pincode)', { count: 'exact' })

    if (typeFilter !== 'all') {
      dbQuery = dbQuery.eq('shipment_type', typeFilter)
    }
    dbQuery = dbQuery.order('created_at', { ascending: false })

    // Apply filters
    if (statusFilter !== 'all') {
      dbQuery = dbQuery.eq('shipment_status', statusFilter)
    }
    if (pickupFilter !== 'all') {
      dbQuery = dbQuery.eq('pickup_status', pickupFilter)
    }
    // Keep only characters an AWB or tracking number can have, so the or() filter cannot break.
    const term = query.replace(/[^A-Za-z0-9 _-]/g, '').trim().slice(0, 64)
    if (term) {
      // Search by tracking number or AWB
      dbQuery = dbQuery.or(`tracking_number.ilike.%${term}%,awb_code.ilike.%${term}%`)
    }

    // Paginate
    dbQuery = dbQuery.range(from, to)

    const { data: shipments, error, count: totalCount } = await dbQuery

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    // Map user names from auth.users using service role key if available
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    const userMap = new Map<string, { email: string; name: string }>()

    if (serviceRoleKey && shipments && shipments.length > 0) {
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
        const { data: authData } = await supabaseAdmin.auth.admin.listUsers()
        authData?.users?.forEach((u: any) => {
          userMap.set(u.id, {
            email: u.email || 'N/A',
            name: u.user_metadata?.full_name || u.user_metadata?.name || 'Customer'
          })
        })
      } catch (err) {
        console.error('Error fetching user auth data in shipments list:', err)
      }
    }

    // A return is delivered to a warehouse. When the shipment has none saved, show the default one
    // (the shipment detail page does the same). Read once, only if a return in this page needs it.
    let defaultWarehouse: { name?: string; city?: string; pincode?: string | number } | null = null
    if ((shipments || []).some((s: any) => s.shipment_type === 'Reverse' && !s.warehouse)) {
      const { data: wh } = await supabase
        .from('warehouses')
        .select('name, city, pincode')
        .eq('is_default', true)
        .maybeSingle()
      defaultWarehouse = wh
    }

    const mappedShipments = (shipments || []).map((s: any) => {
      const order = s.order
      const userId = order?.user_id
      const authUser = userId ? userMap.get(userId) : null
      
      const customerName = authUser?.name || order?.address?.recipientName || 'Guest Customer'
      const customerEmail = authUser?.email || 'N/A'

      const returnWarehouse = s.shipment_type === 'Reverse' ? (s.warehouse || defaultWarehouse) : undefined

      const date = s.created_at ? new Date(s.created_at).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true
      }) : 'N/A'

      return {
        id: s.id,
        created_at: s.created_at,
        date,
        orderId: s.order_id,
        displayOrderId: order?.id ? `#ORD-${order.id.slice(0, 8).toUpperCase()}` : 'N/A',
        customerName,
        customerEmail,
        warehouseId: s.warehouse_id,
        shipmentType: s.shipment_type,
        provider: s.provider,
        shipmentStatus: s.shipment_status,
        pickupStatus: s.pickup_status,
        shiprocketOrderId: s.shiprocket_order_id || null,
        courierName: s.courier_name,
        trackingNumber: s.tracking_number,
        awbCode: s.awb_code,
        weight: s.weight,
        shippingLabelUrl: s.shipping_label_url,
        trackingUrl: s.tracking_url,
        destinationCity: order?.address?.city || null,
        destinationPincode: String(order?.address?.pin_code || order?.address?.pincode || order?.address?.postal_code || order?.address?.postalCode || '') || null,
        // Returns only: where the parcel goes (our warehouse). The destination fields above are then the pickup place.
        ...(returnWarehouse !== undefined ? {
          warehouseName: returnWarehouse?.name || null,
          warehouseCity: returnWarehouse?.city || null,
          warehousePincode: returnWarehouse?.pincode ? String(returnWarehouse.pincode) : null
        } : {})
      }
    })

    return NextResponse.json({
      success: true,
      shipments: mappedShipments,
      totalCount: totalCount || 0
    })
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const supabase = await createServerClient()
    const body = await request.json()

    const {
      orderId,
      warehouseId,
      parentShipmentId,
      shipmentType,
      courierName,
      courierId,
      trackingUrl,
      weight,
      length,
      breadth,
      height,
      remarks
    } = body

    if (!orderId) {
      return NextResponse.json({ error: 'Order ID is required' }, { status: 400 })
    }

    const payload: any = {
      order_id: orderId,
      warehouse_id: warehouseId ? parseInt(warehouseId) : null,
      parent_shipment_id: parentShipmentId ? parseInt(parentShipmentId) : null,
      shipment_type: shipmentType || 'Forward',
      provider: 'Shiprocket',
      shipment_status: 'Pending',
      pickup_status: 'Pending',
      courier_name: courierName || null,
      courier_id: courierId ? parseInt(courierId) : null,
      tracking_number: null,
      tracking_url: trackingUrl || null,
      awb_code: null,
      weight: weight ? parseFloat(weight) : null,
      length: length ? parseFloat(length) : null,
      breadth: breadth ? parseFloat(breadth) : null,
      height: height ? parseFloat(height) : null,
      remarks: remarks || null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    }

    const { data: shipment, error } = await supabase
      .from('shipments')
      .insert(payload)
      .select()
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    return NextResponse.json({
      success: true,
      shipment: {
        id: shipment.id,
        orderId: shipment.order_id
      }
    }, { status: 201 })
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 })
  }
}
