import { after } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { sendOrderShippedEmail, sendOrderDeliveredEmail } from '@/lib/email-notifications'
import { fulfillmentRank } from '@/lib/orderRules'

// The pure rules live in lib/orderRules.ts so client components can use them; re-exported here.
export { FULFILLMENT_FLOW, ADMIN_SETTABLE_FULFILLMENT, fulfillmentRank, isCodOrder } from '@/lib/orderRules'

/** Shipment status -> order status. Anything not listed leaves the order alone. */
const ORDER_STATUS_FOR_SHIPMENT: Record<string, 'Shipped' | 'Delivered'> = {
  'Picked Up': 'Shipped',
  'In Transit': 'Shipped',
  'Out For Delivery': 'Shipped',
  Delivered: 'Delivered',
}

/**
 * Moves the order forward when its forward shipment status changes.
 * - never for return shipments, never for a Cancelled order, never backwards
 * - compare-and-swap on the current status, so only one caller wins and the customer
 *   email is sent once
 * - does not touch the payment status (a delivered COD order stays PENDING)
 * Never throws: a failure here must not fail the shipment request.
 */
export async function syncOrderStatusFromShipment(
  supabase: SupabaseClient,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  shipment: Record<string, any>
): Promise<{ changed: boolean; to?: string }> {
  try {
    const target = ORDER_STATUS_FOR_SHIPMENT[String(shipment?.shipment_status || '')]
    if (!target || shipment.shipment_type !== 'Forward' || !shipment.order_id) return { changed: false }

    const { data: order, error } = await supabase
      .from('orders')
      .select('id, fulfillment_status')
      .eq('id', shipment.order_id)
      .single()
    if (error || !order) return { changed: false }

    const current: string | null = order.fulfillment_status ?? null
    if (current === 'Cancelled') return { changed: false }
    const currentRank = fulfillmentRank(current)
    if (currentRank < fulfillmentRank('Confirmed')) return { changed: false } // not approved
    if (currentRank >= fulfillmentRank(target)) return { changed: false } // same or later

    let query = supabase
      .from('orders')
      .update({ fulfillment_status: target, updated_at: new Date().toISOString() })
      .eq('id', order.id)
    query = current === null ? query.is('fulfillment_status', null) : query.eq('fulfillment_status', current)
    const { data: won, error: updErr } = await query.select('id')
    if (updErr || !won || won.length !== 1) return { changed: false }

    const info = {
      orderId: String(order.id),
      courierName: shipment.courier_name || null,
      awbCode: shipment.awb_code || null,
      trackingUrl: shipment.tracking_url || null,
    }
    after(() => (target === 'Shipped' ? sendOrderShippedEmail(info) : sendOrderDeliveredEmail(info)))
    return { changed: true, to: target }
  } catch (err) {
    console.error('[Order Flow] Could not sync order status from shipment:', err instanceof Error ? err.message : err)
    return { changed: false }
  }
}

/** Returns the Shiprocket error text from a response body, never the whole body. */
export function shiprocketErrorText(body: unknown, fallback: string): string {
  const parts: string[] = []
  if (body && typeof body === 'object') {
    const data = body as { message?: unknown; response?: { data?: { awb_assign_error?: unknown } }; errors?: unknown }
    if (typeof data.message === 'string' && data.message) parts.push(data.message)
    const awbErr = data.response?.data?.awb_assign_error
    if (typeof awbErr === 'string' && awbErr) parts.push(awbErr)
    if (data.errors && typeof data.errors === 'object') {
      for (const [field, errs] of Object.entries(data.errors)) {
        parts.push(`${field}: ${Array.isArray(errs) ? errs.join(', ') : String(errs)}`)
      }
    }
  }
  return parts.length ? [...new Set(parts)].join(' - ') : fallback
}
