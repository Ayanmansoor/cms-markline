import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth/require-admin'
import { shiprocketFetch } from '@/lib/shiprocket'
import { shiprocketErrorText, syncOrderStatusFromShipment } from '@/lib/orderFlow'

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

    const supabase = auth.supabase

    // Fetch existing shipment
    const { data: shipment, error: getErr } = await supabase
      .from('shipments')
      .select('*')
      .eq('id', shipmentRowId)
      .single()

    if (getErr || !shipment) {
      return NextResponse.json({ error: 'Shipment not found' }, { status: 404 })
    }

    if (shipment.shipment_status === 'Cancelled') {
      return NextResponse.json({ error: 'This shipment is cancelled. Pickup cannot be scheduled.' }, { status: 400 })
    }
    // A return only gets a (new) pickup when it is still waiting, or after a failed pickup.
    if (shipment.shipment_type === 'Reverse') {
      const pickup = shipment.pickup_status || 'Pending'
      if (pickup !== 'Pending' && pickup !== 'Failed') {
        return NextResponse.json({ error: `This return's pickup is ${shipment.pickup_status || 'Pending'}. A pickup cannot be scheduled now.` }, { status: 400 })
      }
    }
    if (!shipment.awb_code) {
      return NextResponse.json({ error: 'Assign a courier and generate the AWB before scheduling a pickup.' }, { status: 400 })
    }
    const srShipmentId = Number(shipment.shipment_id)
    if (!shipment.shipment_id || !Number.isInteger(srShipmentId) || srShipmentId <= 0) {
      return NextResponse.json({ error: 'This shipment has no Shiprocket shipment id, so a pickup cannot be scheduled.' }, { status: 400 })
    }

    let resData: any = null
    try {
      const res = await shiprocketFetch('/courier/generate/pickup', {
        method: 'POST',
        body: JSON.stringify({ shipment_id: [srShipmentId] })
      })
      resData = await res.json().catch(() => null)

      if (!res.ok || resData?.pickup_status !== 1) {
        const errMsg = shiprocketErrorText(resData, 'Shiprocket did not schedule the pickup')
        console.error('[schedule-pickup] Shiprocket refused the pickup:', errMsg)
        return NextResponse.json({ error: errMsg }, { status: 502 })
      }
    } catch (err: any) {
      console.error('[schedule-pickup] Shiprocket call failed:', err?.message || err)
      return NextResponse.json({ error: 'Could not reach Shiprocket. Nothing was changed.' }, { status: 502 })
    }

    const pickupResponseData = resData.response || {}
    const updates = {
      shipment_status: 'Pickup Scheduled',
      pickup_status: 'Scheduled',
      pickup_scheduled_at: pickupResponseData.pickup_scheduled_date || new Date().toISOString(),
      pickup_requested_at: new Date().toISOString(),
      remarks: (typeof pickupResponseData.data === 'string' && pickupResponseData.data) || `Pickup confirmed. AWB: ${shipment.awb_code}`,
      updated_at: new Date().toISOString()
    }

    const { data: updatedShipment, error: updateErr } = await supabase
      .from('shipments')
      .update(updates)
      .eq('id', shipmentRowId)
      .select()
      .single()

    if (updateErr) {
      console.error('[schedule-pickup] Pickup scheduled at Shiprocket but saving it failed:', updateErr.message)
      return NextResponse.json({ error: `Pickup was scheduled at Shiprocket but could not be saved: ${updateErr.message}` }, { status: 500 })
    }

    await syncOrderStatusFromShipment(supabase, updatedShipment)

    return NextResponse.json({ success: true, shipment: updatedShipment })
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 })
  }
}
