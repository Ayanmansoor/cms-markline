import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth/require-admin'

/**
 * Lightweight filter endpoint for Assignment Comboboxes
 * (mirrors `/api/category/collection/filter` pattern).
 */
export async function GET(request: Request) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const { searchParams } = new URL(request.url)
    const creatorId = searchParams.get('creatorId')
    const includeAssignedLinkId = searchParams.get('includeLinkId')
    const { supabase } = auth

    let query = supabase
      .from('creator_product_assignments')
      .select(
        `
        id,
        creator_id,
        product_id,
        variant_id,
        quantity,
        status,
        creators ( id, full_name ),
        product ( id, name, slug ),
        product_variants ( id, sku )
      `
      )
      .neq('status', 'cancelled')
      .order('assigned_at', { ascending: false })

    if (creatorId) {
      query = query.eq('creator_id', creatorId)
    }

    const [{ data: assignments, error: aErr }, { data: existingLinks }] = await Promise.all([
      query,
      supabase.from('creator_referral_links').select('id, assignment_id'),
    ])

    if (aErr) {
      return NextResponse.json({ error: aErr.message }, { status: 400 })
    }

    const usedAssignmentMap = new Map<string, string>()
    for (const l of existingLinks || []) {
      if (l.assignment_id) {
        usedAssignmentMap.set(l.assignment_id, l.id)
      }
    }

    const items = (assignments || []).map((a: any) => {
      const linkedId = usedAssignmentMap.get(a.id)
      const isAvailable = !linkedId || (includeAssignedLinkId && linkedId === includeAssignedLinkId)
      return {
        id: a.id,
        creator_id: a.creator_id,
        product_id: a.product_id,
        product_slug: a.product?.slug || '',
        creator_name: a.creators?.full_name || 'Unknown Creator',
        product_name: a.product?.name || `Product #${a.product_id}`,
        variant_sku: a.product_variants?.sku || `Variant #${a.variant_id}`,
        quantity: a.quantity,
        status: a.status,
        has_referral_link: Boolean(linkedId),
        is_available: Boolean(isAvailable),
      }
    })

    return NextResponse.json({ success: true, assignments: items })
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal Server Error' }, { status: 500 })
  }
}

