import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth/require-admin'
import { payoutDetailsSchema, toPayoutDetailsRow } from '@/lib/validations/creator'
import {
  PAYOUT_DETAILS_COLUMNS,
  payoutConstraintMessage,
  presentPayoutDetails,
  type StoredPayoutDetails,
} from '@/lib/creator/payout-details'

// Payout details are private money data. The table has RLS with no policies, so only the
// service-role client returned by requireAdmin() can use it. Never log a payout value:
// log the creator id and error codes only (Postgres `details` contains the failing row).

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}

function logFailure(action: string, creatorId: string, code: string | undefined) {
  console.error(`[payout-details] ${action} failed`, { creatorId, code: code || 'unknown' })
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const { id } = await params
    if (!UUID_RE.test(id)) return json({ error: 'Invalid creator ID' }, 400)

    const reveal = new URL(request.url).searchParams.get('reveal') === '1'
    const { data, error } = await auth.supabase
      .from('creator_payout_details')
      .select(PAYOUT_DETAILS_COLUMNS)
      .eq('creator_id', id)
      .maybeSingle()

    if (error) {
      logFailure('read', id, error.code)
      return json({ error: 'Failed to load payout details' }, 500)
    }
    if (!data) return json({ details: null })

    return json({ details: presentPayoutDetails(data as StoredPayoutDetails, reveal) })
  } catch {
    return json({ error: 'Failed to load payout details' }, 500)
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  let creatorId = ''
  try {
    const { id } = await params
    creatorId = id
    if (!UUID_RE.test(id)) return json({ error: 'Invalid creator ID' }, 400)

    let body: unknown
    try {
      body = await request.json()
    } catch {
      // The parser's message quotes the body, so it is not passed on.
      return json({ error: 'Invalid JSON body' }, 400)
    }

    const parsed = payoutDetailsSchema.safeParse(body)
    if (!parsed.success) {
      const issue = parsed.error.issues[0]
      return json(
        {
          error: issue?.message || 'Validation failed',
          field: typeof issue?.path?.[0] === 'string' ? issue.path[0] : null,
        },
        400
      )
    }
    const input = parsed.data
    const { supabase } = auth

    const { data: creator, error: creatorError } = await supabase
      .from('creators')
      .select('id')
      .eq('id', id)
      .maybeSingle()
    if (creatorError) {
      logFailure('creator lookup', id, creatorError.code)
      return json({ error: 'Failed to save payout details' }, 500)
    }
    if (!creator) return json({ error: 'Creator not found' }, 404)

    const { data: existing, error: existingError } = await supabase
      .from('creator_payout_details')
      .select('account_number, pan_number')
      .eq('creator_id', id)
      .maybeSingle()
    if (existingError) {
      logFailure('read', id, existingError.code)
      return json({ error: 'Failed to save payout details' }, 500)
    }

    // An empty account number keeps the saved one, so the form never has to show it.
    // Switching to UPI clears it (toPayoutDetailsRow), so UPI -> bank needs a new number.
    const accountNumber = input.account_number || existing?.account_number || null
    if (input.payout_method === 'bank' && !accountNumber) {
      return json({ error: 'Account number is required', field: 'account_number' }, 400)
    }
    // An empty PAN keeps the saved one; `clear_pan: true` removes it.
    const panNumber = input.clear_pan ? null : input.pan_number || existing?.pan_number || null

    const row = toPayoutDetailsRow({
      ...input,
      account_number: accountNumber,
      pan_number: panNumber,
    })

    const { data: saved, error } = await supabase
      .from('creator_payout_details')
      .upsert({ creator_id: id, ...row }, { onConflict: 'creator_id' })
      .select(PAYOUT_DETAILS_COLUMNS)
      .single()

    if (error) {
      logFailure('save', id, error.code)
      if (error.code === '23514') return json(payoutConstraintMessage(error.message), 400)
      if (error.code === '23503') return json({ error: 'Creator not found' }, 404)
      return json({ error: 'Failed to save payout details' }, 500)
    }

    return json({ success: true, details: presentPayoutDetails(saved as StoredPayoutDetails) })
  } catch {
    logFailure('save', creatorId, 'exception')
    return json({ error: 'Failed to save payout details' }, 500)
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const { id } = await params
    if (!UUID_RE.test(id)) return json({ error: 'Invalid creator ID' }, 400)

    const { data, error } = await auth.supabase
      .from('creator_payout_details')
      .delete()
      .eq('creator_id', id)
      .select('creator_id')

    if (error) {
      logFailure('delete', id, error.code)
      return json({ error: 'Failed to delete payout details' }, 500)
    }

    return json({ success: true, deleted: (data?.length ?? 0) > 0 })
  } catch {
    return json({ error: 'Failed to delete payout details' }, 500)
  }
}
