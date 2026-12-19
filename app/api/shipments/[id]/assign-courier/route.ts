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
    const body = await request.json().catch(() => ({}))
    const { courierId, courierName } = body || {}

    const courierIdNum = Number(courierId)
    if (!courierId || !Number.isInteger(courierIdNum) || courierIdNum <= 0 || !courierName || typeof courierName !== 'string') {
      return NextResponse.json({ error: 'courierId (a number) and courierName are required' }, { status: 400 })
    }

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
      return NextResponse.json({ error: 'This shipment is cancelled. A courier cannot be assigned.' }, { status: 400 })
    }
    if (shipment.shipment_type === 'Reverse' && shipment.pickup_status === 'Cancelled') {
      return NextResponse.json({ error: 'This return is cancelled. A courier cannot be assigned.' }, { status: 400 })
    }

    const srShipmentId = Number(shipment.shipment_id)
    if (!shipment.shipment_id || !Number.isInteger(srShipmentId) || srShipmentId <= 0) {
      return NextResponse.json({ error: 'This shipment has no Shiprocket shipment id, so a courier cannot be assigned.' }, { status: 400 })
    }

    let assignData: any = null
    try {
      const assignRes = await shiprocketFetch('/courier/assign/awb', {
        method: 'POST',
        // A return (reverse pickup) needs is_return: 1. The forward request stays exactly as before.
        body: JSON.stringify(
          shipment.shipment_type === 'Reverse'
            ? { shipment_id: srShipmentId, courier_id: courierIdNum, is_return: 1 }
            : { shipment_id: srShipmentId, courier_id: courierIdNum }
        )
      })
      assignData = await assignRes.json().catch(() => null)

      // awb_assign_status 0 also covers a low Shiprocket wallet balance (status_code 350)
      if (assignData?.awb_assign_status === 0) {
        const errMsg = shiprocketErrorText(assignData, 'AWB assignment failed')
        console.error('[assign-courier] Shiprocket refused the AWB:', errMsg)
        return NextResponse.json({ error: errMsg, shiprocketStatusCode: assignData.status_code }, { status: 402 })
      }

      if (!assignRes.ok) {
        const errMsg = shiprocketErrorText(assignData, `Shiprocket returned HTTP ${assignRes.status}`)
        console.error('[assign-courier] Shiprocket error:', errMsg)
        return NextResponse.json({ error: errMsg }, { status: 502 })
      }
    } catch (err: any) {
      console.error('[assign-courier] Shiprocket call failed:', err?.message || err)
      return NextResponse.json({ error: 'Could not reach Shiprocket. Nothing was changed.' }, { status: 502 })
    }

    const awbCode = assignData?.response?.data?.awb_code
    if (!awbCode) {
      const errMsg = shiprocketErrorText(assignData, 'Shiprocket did not return an AWB number')
      console.error('[assign-courier] No AWB in the Shiprocket response:', errMsg)
      return NextResponse.json({ error: `Shiprocket did not assign an AWB: ${errMsg}` }, { status: 502 })
    }

    const updates: Record<string, any> = {
      courier_id: courierIdNum,
      courier_name: courierName,
      awb_code: String(awbCode),
      tracking_number: String(awbCode),
      tracking_url: `https://www.shiprocket.in/shipment-tracking/${awbCode}`,
      shipment_status: 'AWB Generated',
      updated_at: new Date().toISOString()
    }

    const { data: updatedShipment, error: updateErr } = await supabase
      .from('shipments')
      .update(updates)
      .eq('id', shipmentRowId)
      .select()
      .single()

    if (updateErr) {
      console.error('[assign-courier] AWB assigned at Shiprocket but saving it failed:', updateErr.message)
      return NextResponse.json({ error: `AWB ${awbCode} was assigned at Shiprocket but could not be saved: ${updateErr.message}` }, { status: 500 })
    }

    await syncOrderStatusFromShipment(supabase, updatedShipment)

    return NextResponse.json({ success: true, shipment: updatedShipment })
  } catch (error: any) {
    console.error('[assign-courier] Unhandled error:', error?.message || error)
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 })
  }
}
