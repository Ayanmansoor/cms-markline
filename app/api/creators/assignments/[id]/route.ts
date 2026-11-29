import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth/require-admin'
import { updateAssignmentSchema } from '@/lib/validations/creator'

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const { id } = await params
    const body = await request.json()
    const parsed = updateAssignmentSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Validation failed' },
        { status: 400 }
      )
    }

    const { status, notes } = parsed.data
    const { supabase } = auth
    const now = new Date().toISOString()

    const updateData: Record<string, any> = {
      status,
      updated_at: now,
    }
    if (status === 'sent') updateData.sent_at = now
    if (status === 'received') updateData.received_at = now
    if (notes !== undefined) updateData.notes = notes

    const { data: assignment, error } = await supabase
      .from('creator_product_assignments')
      .update(updateData)
      .eq('id', id)
      .select()
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    return NextResponse.json({ success: true, assignment })
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal Server Error' }, { status: 500 })
  }
}

