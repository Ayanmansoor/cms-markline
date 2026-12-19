import { NextResponse, after } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { hasInternalSecret } from '@/lib/auth/internal-secret'
import { requireAdmin } from '@/lib/auth/require-admin'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { createClient } from '@supabase/supabase-js'
import { shiprocketFetch } from '@/lib/shiprocket'
import { sendOrderCancelledEmail } from '@/lib/email-notifications'
import { fulfillmentRank, isCodOrder, shiprocketErrorText } from '@/lib/orderFlow'
import { isCancelledStatus, forwardShipmentRank, SHIPMENT_EXCEPTION_STATUSES } from '@/lib/orderRules'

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

type ShiprocketCancelResult = { ok: true; alreadyCancelled: boolean } | { ok: false; message: string }

/**
 * One Shiprocket cancel call. Success only on a 2xx answer without an error in the body.
 * "Already cancelled" at Shiprocket counts as success.
 */
async function cancelAtShiprocket(path: string, payload: object): Promise<ShiprocketCancelResult> {
  let res: Response
  try {
    res = await shiprocketFetch(path, { method: 'POST', body: JSON.stringify(payload) })
  } catch (err) {
    console.error(`[Cancel Order] Shiprocket ${path} call failed:`, err instanceof Error ? err.message : 'unknown error')
    return { ok: false, message: 'Could not reach Shiprocket' }
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const body: any = await res.json().catch(() => null)
  const bodyError = typeof body?.error === 'string' ? body.error : ''
  const message = shiprocketErrorText(body, bodyError || `Shiprocket returned HTTP ${res.status}`)
  if (/already\s+(been\s+)?cancel/i.test(`${message} ${bodyError}`)) {
    console.log(`[Cancel Order] Shiprocket ${path}: already cancelled (HTTP ${res.status})`)
    return { ok: true, alreadyCancelled: true }
  }
  const statusCode = Number(body?.status_code ?? body?.status ?? 0)
  const failed = !res.ok || body?.success === false || statusCode >= 400 || Boolean(bodyError)
  if (failed) {
    console.error(`[Cancel Order] Shiprocket ${path} refused (HTTP ${res.status}): ${message.slice(0, 200)}`)
    return { ok: false, message }
  }
  return { ok: true, alreadyCancelled: false }
}

/**
 * Puts the ordered quantities back on product_variants.stock.
 * PostgREST has no atomic increment, so this reads and then writes each variant. Only the request
 * that won the cancel compare-and-swap calls it, so one order is restored once; an order placed for
 * the same variant at the same moment can still overwrite one of the two writes.
 */
async function restoreStock(supabase: SupabaseClient, orderId: string): Promise<{ ok: boolean; failed: string[] }> {
  const failed: string[] = []
  const { data: items, error } = await supabase
    .from('order_items')
    .select('variant_id, quantity')
    .eq('order_id', orderId)
  if (error) {
    console.error(`[Cancel Order] Order ${orderId}: items could not be read, stock not restored:`, error.message)
    return { ok: false, failed: ['all'] }
  }

  const perVariant = new Map<string, number>()
  for (const item of items || []) {
    if (!item.variant_id) continue
    const qty = Number(item.quantity) || 1
    perVariant.set(String(item.variant_id), (perVariant.get(String(item.variant_id)) || 0) + qty)
  }

  for (const [variantId, qty] of perVariant) {
    const { data: variant, error: readErr } = await supabase
      .from('product_variants')
      .select('id, stock')
      .eq('id', variantId)
      .maybeSingle()
    if (readErr || !variant) {
      failed.push(variantId)
      continue
    }
    const { error: writeErr } = await supabase
      .from('product_variants')
      .update({ stock: (Number(variant.stock) || 0) + qty })
      .eq('id', variantId)
    if (writeErr) failed.push(variantId)
  }

  if (failed.length) {
    console.error(`[Cancel Order] Order ${orderId}: stock not restored for variants ${failed.join(', ')}`)
  }
  return { ok: failed.length === 0, failed }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  // Called by admins, or by the storefront server once it has checked the customer owns the order.
  // The storefront sends its own customer and admin cancellation emails, so the CMS only emails
  // the customer when an admin cancels here.
  const fromStorefront = hasInternalSecret(request)
  if (!fromStorefront) {
    const auth = await requireAdmin()
    if (!auth.authorized) return auth.response
  }

  try {
    const { id: orderId } = await params
    const supabase = await getSupabaseClient()
    const body = await request.json().catch(() => ({}))
    const cancelReason = String(body?.cancelReason || 'Customer / Admin Cancelled').slice(0, 500)

    // 1. Fetch order details
    const { data: order, error: orderError } = await supabase
      .from('orders')
      .select('*')
      .eq('id', orderId)
      .single()

    if (orderError || !order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 })
    }

    // Idempotency: If order is already cancelled, return existing state
    if (order.fulfillment_status === 'Cancelled') {
      return NextResponse.json({
        success: true,
        message: 'Order is already cancelled.',
        order
      })
    }

    if (fulfillmentRank(order.fulfillment_status) >= fulfillmentRank('Shipped')) {
      return NextResponse.json({
        error: `This order is already ${order.fulfillment_status}. It cannot be cancelled through the pre-handover cancellation flow.`
      }, { status: 400 })
    }

    // 2. Fetch associated forward shipment
    const { data: shipments } = await supabase
      .from('shipments')
      .select('*')
      .eq('order_id', orderId)
      .eq('shipment_type', 'Forward')
      .order('created_at', { ascending: false })

    const shipment = shipments && shipments.length > 0 ? shipments[0] : null

    // 3. SERVER-SIDE HANDOVER VERIFICATION
    if (shipment) {
      const isPickedUp = Boolean(
        shipment.picked_up_at ||
        shipment.pickup_status === 'Picked Up' ||
        forwardShipmentRank(shipment.shipment_status) >= forwardShipmentRank('Picked Up') ||
        (SHIPMENT_EXCEPTION_STATUSES as readonly string[]).includes(shipment.shipment_status)
      )

      if (isPickedUp) {
        return NextResponse.json({
          error: 'Shipment has already been handed over to the courier. This order cannot be cancelled through the pre-handover cancellation flow.'
        }, { status: 400 })
      }
    }

    // 4. SHIPROCKET CANCELLATION. It must really succeed before anything is changed here.
    const activeShipment = shipment && !isCancelledStatus(shipment.shipment_status) ? shipment : null
    if (activeShipment && activeShipment.awb_code) {
      const awbResult = await cancelAtShiprocket('/orders/cancel/shipment/awbs', { awbs: [activeShipment.awb_code] })
      if (!awbResult.ok) {
        return NextResponse.json({
          error: `Shiprocket did not cancel the shipment (AWB ${activeShipment.awb_code}): ${awbResult.message}. The order has not been cancelled.`
        }, { status: 502 })
      }
      // The AWB is cancelled; also cancel the Shiprocket order. Its result does not block the cancel.
      if (activeShipment.shiprocket_order_id) {
        await cancelAtShiprocket('/orders/cancel', { ids: [parseInt(activeShipment.shiprocket_order_id) || activeShipment.shiprocket_order_id] })
      }
    } else if (activeShipment && activeShipment.shiprocket_order_id) {
      const orderResult = await cancelAtShiprocket('/orders/cancel', { ids: [parseInt(activeShipment.shiprocket_order_id) || activeShipment.shiprocket_order_id] })
      if (!orderResult.ok) {
        return NextResponse.json({
          error: `Shiprocket did not cancel order ${activeShipment.shiprocket_order_id}: ${orderResult.message}. The order has not been cancelled.`
        }, { status: 502 })
      }
    }

    // 5. Cancel the order with a compare-and-swap on the status and payment we read, so only one
    //    request wins (double clicks, the storefront and an admin at once) and stock is restored once.
    //    Payment status is never changed here. A refund is due only for a paid online order.
    let current = order
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let updatedOrder: any = null
    let refundDue = false
    let isCod = false
    for (let attempt = 0; attempt < 3 && !updatedOrder; attempt++) {
      isCod = isCodOrder(current)
      const paid = String(current.payment_status || '').toUpperCase() === 'PAID'
      refundDue = !isCod && paid
      const existingRefund = String(current.refund_status || '').toUpperCase()

      const now = new Date().toISOString()
      let query = supabase
        .from('orders')
        .update({
          fulfillment_status: 'Cancelled',
          return_status: 'None',
          cancel_reason: cancelReason,
          refund_status: refundDue ? (existingRefund && existingRefund !== 'NONE' ? current.refund_status : 'PENDING') : 'NONE',
          updated_at: now
        })
        .eq('id', orderId)
      query = current.fulfillment_status === null || current.fulfillment_status === undefined
        ? query.is('fulfillment_status', null)
        : query.eq('fulfillment_status', current.fulfillment_status)
      query = current.payment_status === null || current.payment_status === undefined
        ? query.is('payment_status', null)
        : query.eq('payment_status', current.payment_status)
      const { data: won, error: updateOrderError } = await query.select('*')

      if (updateOrderError) {
        console.error(`[Cancel Order] Order ${orderId} could not be updated:`, updateOrderError.message)
        return NextResponse.json({ error: 'The order could not be cancelled. Please try again.' }, { status: 500 })
      }
      if (won && won.length === 1) {
        updatedOrder = won[0]
        break
      }

      // Someone else changed the order first: look again.
      const { data: again } = await supabase.from('orders').select('*').eq('id', orderId).single()
      if (!again) return NextResponse.json({ error: 'Order not found' }, { status: 404 })
      if (again.fulfillment_status === 'Cancelled') {
        return NextResponse.json({ success: true, message: 'Order is already cancelled.', order: again })
      }
      if (fulfillmentRank(again.fulfillment_status) >= fulfillmentRank('Shipped')) {
        return NextResponse.json({ error: `This order is now ${again.fulfillment_status} and cannot be cancelled.` }, { status: 409 })
      }
      current = again
    }
    if (!updatedOrder) {
      return NextResponse.json({ error: 'The order kept changing. Reload and try again.' }, { status: 409 })
    }

    // 6. Mark the shipment cancelled (Shiprocket already confirmed above)
    if (activeShipment) {
      const now = new Date().toISOString()
      const { error: shipErr } = await supabase
        .from('shipments')
        .update({
          shipment_status: 'Cancelled',
          pickup_status: 'Cancelled',
          cancelled_at: now,
          updated_at: now
        })
        .eq('id', activeShipment.id)
      if (shipErr) {
        console.error(`[Cancel Order] Order ${orderId} cancelled but shipment ${activeShipment.id} was not updated:`, shipErr.message)
      }
    }

    // 7. Return the stock. COD reduced it when the order was placed, online when it was paid.
    let stockWarning: string | undefined
    const paidNow = String(updatedOrder.payment_status || '').toUpperCase() === 'PAID'
    if (isCod || paidNow) {
      const stock = await restoreStock(supabase, orderId)
      if (!stock.ok) stockWarning = `Stock could not be restored for variant(s) ${stock.failed.join(', ')}. Please correct it by hand.`
    }

    // 8. Customer email: only for admin cancels; the storefront emails its own customers.
    if (!fromStorefront) {
      after(async () => {
        await sendOrderCancelledEmail({
          orderId,
          cancelReason
        })
      })
    }

    return NextResponse.json({
      success: true,
      message: refundDue
        ? 'Order cancelled. Refund status set to PENDING.'
        : 'Order cancelled. No refund is due.',
      order: updatedOrder,
      ...(stockWarning ? { warning: stockWarning } : {})
    })

  } catch (error: unknown) {
    console.error('[Cancel Order] Unhandled error:', error instanceof Error ? error.message : 'unknown error')
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}
