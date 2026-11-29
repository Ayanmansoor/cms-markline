import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth/require-admin'
import { updateReferralLinkSchema } from '@/lib/validations/creator'
import { buildEncryptedReferralUrl } from '@/lib/creator/referral-token'

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const { id } = await params
    const body = await request.json()
    const parsed = updateReferralLinkSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Validation failed' },
        { status: 400 }
      )
    }

    const payload = parsed.data
    const { supabase } = auth

    const { data: currentLink, error: currentErr } = await supabase
      .from('creator_referral_links')
      .select('id, referral_code, assignment_id')
      .eq('id', id)
      .single()

    if (currentErr || !currentLink) {
      return NextResponse.json({ error: 'Referral link not found' }, { status: 404 })
    }

    const targetAssignmentId = payload.assignment_id || currentLink.assignment_id
    let productId: string | number | null = null
    let creatorId: string | null = null
    let productSlug: string | null = null

    if (targetAssignmentId) {
      const { data: assignment } = await supabase
        .from('creator_product_assignments')
        .select('id, creator_id, product_id, product(id, slug)')
        .eq('id', targetAssignmentId)
        .single()

      if (!assignment) {
        return NextResponse.json({ error: 'Product assignment not found' }, { status: 404 })
      }
      creatorId = String(assignment.creator_id)
      productId = assignment.product_id
      productSlug = (assignment as any).product?.slug || null

      if (payload.assignment_id) {
        const { data: existingForAssignment } = await supabase
          .from('creator_referral_links')
          .select('id')
          .eq('assignment_id', payload.assignment_id)
          .neq('id', id)
          .maybeSingle()

        if (existingForAssignment) {
          return NextResponse.json(
            { error: 'Another referral link is already assigned to this product assignment' },
            { status: 400 }
          )
        }
      }
    }

    // Note: Existing snapshotted records in creator_commissions are never altered
    const updateData: Record<string, any> = {
      updated_at: new Date().toISOString(),
    }
    if (payload.assignment_id !== undefined) updateData.assignment_id = payload.assignment_id
    if (payload.is_active !== undefined) updateData.is_active = payload.is_active
    if (targetAssignmentId && productId !== null && creatorId) {
      updateData.destination_url = buildEncryptedReferralUrl(productSlug, {
        rc: currentLink.referral_code,
        ass: targetAssignmentId,
        pi: String(productId),
        ci: creatorId,
      })
    }
    if (payload.commission_type !== undefined) updateData.commission_type = payload.commission_type
    if (payload.commission_value !== undefined) updateData.commission_value = payload.commission_value
    if (payload.attribution_days !== undefined) updateData.attribution_days = payload.attribution_days

    const { data: link, error } = await supabase
      .from('creator_referral_links')
      .update(updateData)
      .eq('id', id)
      .select()
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    return NextResponse.json({ success: true, link })
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal Server Error' }, { status: 500 })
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
    const { supabase } = auth

    // Prevent deleting links with historical order attributions or commissions
    const [{ count: attrCount }, { count: commCount }] = await Promise.all([
      supabase
        .from('creator_order_attributions')
        .select('id', { count: 'exact', head: true })
        .eq('referral_link_id', id),
      supabase
        .from('creator_commissions')
        .select('id', { count: 'exact', head: true })
        .eq('referral_link_id', id),
    ])

    if ((attrCount || 0) > 0 || (commCount || 0) > 0) {
      return NextResponse.json(
        {
          error:
            'Cannot delete a referral link with attributed orders or commissions. Deactivate it instead.',
        },
        { status: 400 }
      )
    }

    // Clean up any click records for this unused link first
    await supabase.from('creator_referral_clicks').delete().eq('referral_link_id', id)

    const { error } = await supabase.from('creator_referral_links').delete().eq('id', id)
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    return NextResponse.json({ success: true })
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal Server Error' }, { status: 500 })
  }
}
