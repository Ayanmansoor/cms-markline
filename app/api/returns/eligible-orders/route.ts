import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth/require-admin'
import { RETURN_WINDOW_DAYS, isCodOrder, returnEligibility } from '@/lib/orderRules'

const MAX_ORDERS = 200

/**
 * Orders a return can be created for right now (see returnEligibility in lib/orderRules.ts).
 * Only orders whose forward shipment was delivered inside the return window can pass, so the
 * search starts from those shipments (newest first, at most 200).
 * Optional ?q= is the start of the order id (with or without "#ORD-").
 */
export async function GET(request: Request) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const supabase = auth.supabase
    const { searchParams } = new URL(request.url)
    const q = (searchParams.get('q') || '').trim().toLowerCase().replace(/^#/, '').replace(/^ord-/, '').replace(/[^0-9a-f-]/g, '').slice(0, 36)
    const now = Date.now()
    const since = new Date(now - RETURN_WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString()

    const { data: delivered, error: shipErr } = await supabase
      .from('shipments')
      .select('id, order_id, shipment_type, shipment_status, delivered_at, warehouse_id, created_at')
      .eq('shipment_type', 'Forward')
      .eq('shipment_status', 'Delivered')
      .gte('delivered_at', since)
      .order('delivered_at', { ascending: false })
      .limit(MAX_ORDERS)
    if (shipErr) return NextResponse.json({ error: shipErr.message }, { status: 400 })

    // Newest delivered forward shipment per order.
    const forwardByOrder = new Map<string, any>()
    for (const s of delivered || []) {
      if (!s.order_id || forwardByOrder.has(s.order_id)) continue
      if (q && !String(s.order_id).toLowerCase().startsWith(q)) continue
      forwardByOrder.set(s.order_id, s)
    }
    const orderIds = [...forwardByOrder.keys()]
    if (orderIds.length === 0) {
      return NextResponse.json({ success: true, orders: [], windowDays: RETURN_WINDOW_DAYS })
    }

    const [ordersRes, reverseRes] = await Promise.all([
      supabase
        .from('orders')
        .select('id, fulfillment_status, grand_total, payment_method, order_mode, payment_status, address(*)')
        .in('id', orderIds),
      supabase
        .from('shipments')
        .select('id, order_id, shipment_type, shipment_status, pickup_status')
        .eq('shipment_type', 'Reverse')
        .in('order_id', orderIds),
    ])
    if (ordersRes.error) return NextResponse.json({ error: ordersRes.error.message }, { status: 400 })
    if (reverseRes.error) return NextResponse.json({ error: reverseRes.error.message }, { status: 400 })

    const ordersById = new Map<string, any>((ordersRes.data || []).map((o: any) => [o.id, o]))
    const result: any[] = []
    for (const orderId of orderIds) {
      const order = ordersById.get(orderId)
      const forward = forwardByOrder.get(orderId)
      const reverses = (reverseRes.data || []).filter((r: any) => r.order_id === orderId)
      const check = returnEligibility(order, forward, reverses, now)
      if (!check.ok) continue
      const addr = Array.isArray(order.address) ? order.address[0] : order.address
      result.push({
        id: order.id,
        displayId: `#ORD-${String(order.id).slice(0, 8).toUpperCase()}`,
        customerName: addr?.recipientName || 'Customer',
        city: addr?.city || null,
        pincode: String(addr?.pin_code || addr?.pincode || '') || null,
        grandTotal: Number(order.grand_total) || 0,
        paymentMethod: isCodOrder(order) ? 'COD' : 'Online',
        deliveredAt: forward.delivered_at,
        forwardShipmentId: forward.id,
        warehouseId: forward.warehouse_id ?? null,
        returnDeadline: check.deadline,
        hoursLeft: check.hoursLeft,
        daysLeft: check.daysLeft,
      })
    }

    return NextResponse.json({ success: true, orders: result, windowDays: RETURN_WINDOW_DAYS })
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 })
  }
}
