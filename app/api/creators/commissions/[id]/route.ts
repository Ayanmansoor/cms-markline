import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth/require-admin'
import { commissionActionSchema } from '@/lib/validations/creator'
import {
  ALLOWED_COMMISSION_TRANSITIONS,
  evaluateCommissionEligibility,
  type CommissionStatus,
} from '@/lib/creator/commission'
import { fetchForwardDeliveredAt } from '@/lib/queries/creators'

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const { id } = await params
    const body = await request.json()
    const parsed = commissionActionSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Validation failed' },
        { status: 400 }
      )
    }

    const { action, notes, cod_remittance_confirmed } = parsed.data
    const { supabase } = auth

    const { data: commission, error: fetchErr } = await supabase
      .from('creator_commissions')
      .select('*, orders(*)')
      .eq('id', id)
      .single()

    if (fetchErr || !commission) {
      return NextResponse.json({ error: 'Commission record not found' }, { status: 404 })
    }

    const currentStatus = (commission.status || 'pending') as CommissionStatus
    const actionToTargetStatus: Record<string, CommissionStatus> = {
      approve: 'approved',
      hold: 'on_hold',
      reject: 'rejected',
      mark_paid: 'paid',
      reverse: 'reversed',
    }
    const targetStatus = actionToTargetStatus[action]

    const allowedNext = ALLOWED_COMMISSION_TRANSITIONS[currentStatus] || []
    if (!allowedNext.includes(targetStatus)) {
      return NextResponse.json(
        {
          error: `Cannot transition commission from "${currentStatus}" to "${targetStatus}".`,
        },
        { status: 400 }
      )
    }

    if (action === 'approve' && commission.orders) {
      // The 7 days run from the shipment's delivery date, so editing the order (for example
      // marking COD money received) does not restart them.
      const deliveredAt = await fetchForwardDeliveredAt(supabase, [commission.orders.id])
      const eligibility = evaluateCommissionEligibility(commission.orders, {
        deliveredAt: deliveredAt.get(commission.orders.id) || null,
        codRemittanceConfirmed: cod_remittance_confirmed === true,
      })
      if (!eligibility.eligible) {
        return NextResponse.json(
          { error: `Commission not eligible for approval: ${eligibility.reason}` },
          { status: 400 }
        )
      }
    }

    if ((action === 'reject' || action === 'reverse') && (!notes || !notes.trim())) {
      return NextResponse.json(
        { error: `A reason/note is required when marking commission as ${targetStatus}` },
        { status: 400 }
      )
    }

    if (action === 'mark_paid' && currentStatus !== 'approved') {
      return NextResponse.json(
        { error: 'Only approved commissions can be marked as paid' },
        { status: 400 }
      )
    }

    const now = new Date().toISOString()
    const historyNote = notes?.trim()
      ? `${commission.notes ? `${commission.notes}\n` : ''}[${now.slice(0, 10)} ${targetStatus.toUpperCase()}]: ${notes.trim()}`
      : commission.notes

    const updateData: Record<string, any> = {
      status: targetStatus,
      updated_at: now,
      notes: historyNote || null,
    }

    if (targetStatus === 'approved') {
      updateData.approved_at = now
      updateData.eligible_at = commission.eligible_at || now
    }
    if (targetStatus === 'paid') {
      updateData.paid_at = now
    }

    // Note: Historical commission_amount is never silently overwritten
    const { data: updated, error: updateErr } = await supabase
      .from('creator_commissions')
      .update(updateData)
      .eq('id', id)
      .select()
      .single()

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 400 })
    }

    return NextResponse.json({ success: true, commission: updated })
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal Server Error' }, { status: 500 })
  }
}

