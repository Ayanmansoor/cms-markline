import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth/require-admin'
import { shiprocketFetch } from '@/lib/shiprocket'
import { shiprocketErrorText } from '@/lib/orderFlow'
import { REVERSE_HANDED_OVER_PICKUP_STATUSES, isCancelledStatus } from '@/lib/orderRules'

type ShiprocketCancelResult = { ok: true; alreadyCancelled: boolean } | { ok: false; message: string }

/**
 * One Shiprocket cancel call, judged exactly like app/api/orders/[id]/cancel/route.ts does.
 * Success only on a 2xx answer without an error in the body. "Already cancelled" counts as success.
 */
async function cancelAtShiprocket(path: string, payload: object): Promise<ShiprocketCancelResult> {
  let res: Response
  try {
    res = await shiprocketFetch(path, { method: 'POST', body: JSON.stringify(payload) })
  } catch (err) {
    console.error(`[Cancel Return] Shiprocket ${path} call failed:`, err instanceof Error ? err.message : 'unknown error')
    return { ok: false, message: 'Could not reach Shiprocket' }
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const body: any = await res.json().catch(() => null)
  const bodyError = typeof body?.error === 'string' ? body.error : ''
  const message = shiprocketErrorText(body, bodyError || `Shiprocket returned HTTP ${res.status}`)
  if (/already\s+(been\s+)?cancel/i.test(`${message} ${bodyError}`)) {
    console.log(`[Cancel Return] Shiprocket ${path}: already cancelled (HTTP ${res.status})`)
    return { ok: true, alreadyCancelled: true }
  }
  const statusCode = Number(body?.status_code ?? body?.status ?? 0)
  const failed = !res.ok || body?.success === false || statusCode >= 400 || Boolean(bodyError)
  if (failed) {
    console.error(`[Cancel Return] Shiprocket ${path} refused (HTTP ${res.status}): ${message.slice(0, 200)}`)
    return { ok: false, message }
  }
  return { ok: true, alreadyCancelled: false }
}

/**
 * Cancels the pickup of a return (Reverse shipment) before the courier has it.
 * Shiprocket must agree first; only then the shipment is marked Cancelled here.
 * The order itself is not changed.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const { id } = await params
    const shipmentRowId = parseInt(id)
    if (Number.isNaN(shipmentRowId)) {
      return NextResponse.json({ error: 'Invalid shipment id' }, { status: 400 })
    }

    const body = await request.json().catch(() => ({}))
    const reason = typeof body?.reason === 'string' ? body.reason.trim().slice(0, 500) : ''

    const supabase = auth.supabase

    const { data: shipment, error: getErr } = await supabase
      .from('shipments')
      .select('*')
      .eq('id', shipmentRowId)
      .single()

    if (getErr || !shipment) {
      return NextResponse.json({ error: 'Shipment not found' }, { status: 404 })
    }

    if (shipment.shipment_type !== 'Reverse') {
      return NextResponse.json({ error: 'Only a return (Reverse) shipment can be cancelled here. Use Cancel order for a forward shipment.' }, { status: 400 })
    }

    const pickup: string = shipment.pickup_status || 'Pending'
    if (pickup === 'Cancelled' || isCancelledStatus(shipment.shipment_status)) {
      return NextResponse.json({ error: 'This return is already cancelled.' }, { status: 400 })
    }
    if ((REVERSE_HANDED_OVER_PICKUP_STATUSES as readonly string[]).includes(pickup)) {
      return NextResponse.json({ error: `This return is already ${pickup}. Its pickup cannot be cancelled now.` }, { status: 400 })
    }

    // Shiprocket first, in the same order as the order cancel: the AWB (if any), then the Shiprocket order.
    const srOrderIds = shipment.shiprocket_order_id
      ? [parseInt(shipment.shiprocket_order_id) || shipment.shiprocket_order_id]
      : null
    if (shipment.awb_code) {
      const awbResult = await cancelAtShiprocket('/orders/cancel/shipment/awbs', { awbs: [shipment.awb_code] })
      if (!awbResult.ok) {
        return NextResponse.json({
          error: `Shiprocket did not cancel the return pickup (AWB ${shipment.awb_code}): ${awbResult.message}. Nothing was changed.`
        }, { status: 502 })
      }
      // The AWB is cancelled; also cancel the Shiprocket order. Like the order cancel, its result does not block.
      if (srOrderIds) {
        await cancelAtShiprocket('/orders/cancel', { ids: srOrderIds })
      }
    } else if (srOrderIds) {
      const orderResult = await cancelAtShiprocket('/orders/cancel', { ids: srOrderIds })
      if (!orderResult.ok) {
        return NextResponse.json({
          error: `Shiprocket did not cancel return order ${shipment.shiprocket_order_id}: ${orderResult.message}. Nothing was changed.`
        }, { status: 502 })
      }
    }

    // Compare-and-swap on the pickup status we read, so a double click changes the row only once.
    const now = new Date().toISOString()
    const updates: Record<string, string> = {
      pickup_status: 'Cancelled',
      shipment_status: 'Cancelled',
      cancelled_at: now,
      updated_at: now
    }
    if (reason) updates.remarks = reason

    let query = supabase
      .from('shipments')
      .update(updates)
      .eq('id', shipmentRowId)
      .eq('shipment_type', 'Reverse')
    query = shipment.pickup_status === null || shipment.pickup_status === undefined
      ? query.is('pickup_status', null)
      : query.eq('pickup_status', shipment.pickup_status)
    const { data: won, error: updateErr } = await query.select()

    if (updateErr) {
      console.error(`[Cancel Return] Shipment ${shipmentRowId}: cancelled at Shiprocket but saving failed:`, updateErr.message)
      return NextResponse.json({ error: 'The return was cancelled at Shiprocket but could not be saved here. Please try again.' }, { status: 500 })
    }
    if (!won || won.length !== 1) {
      const { data: again } = await supabase.from('shipments').select('pickup_status').eq('id', shipmentRowId).maybeSingle()
      if (again?.pickup_status === 'Cancelled') {
        return NextResponse.json({ error: 'This return is already cancelled.' }, { status: 400 })
      }
      return NextResponse.json({ error: 'This return was changed by someone else. Reload the page and try again.' }, { status: 409 })
    }

    return NextResponse.json({ success: true, message: 'Return pickup cancelled.', shipment: won[0] })
  } catch (error: unknown) {
    console.error('[Cancel Return] Unhandled error:', error instanceof Error ? error.message : 'unknown error')
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}
