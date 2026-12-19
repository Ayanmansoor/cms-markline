import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth/require-admin'
import { PICKUP_STATUSES } from '@/lib/orderRules'

/** Counts of ALL return (Reverse) shipments, total and per pickup_status. Counted in the database. */
export async function GET() {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const supabase = auth.supabase
    const countFor = (pickupStatus?: string) => {
      let query = supabase
        .from('shipments')
        .select('id', { count: 'exact', head: true })
        .eq('shipment_type', 'Reverse')
      if (pickupStatus) query = query.eq('pickup_status', pickupStatus)
      return query
    }

    const [totalRes, ...statusRes] = await Promise.all([countFor(), ...PICKUP_STATUSES.map(s => countFor(s))])
    const failed = [totalRes, ...statusRes].find(r => r.error)
    if (failed?.error) return NextResponse.json({ error: failed.error.message }, { status: 400 })

    const byPickupStatus: Record<string, number> = {}
    PICKUP_STATUSES.forEach((s, i) => { byPickupStatus[s] = statusRes[i].count || 0 })

    return NextResponse.json({ success: true, total: totalRes.count || 0, byPickupStatus })
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 })
  }
}
