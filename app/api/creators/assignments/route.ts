import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth/require-admin'
import { createAssignmentSchema } from '@/lib/validations/creator'
import { fetchCreatorAssignments } from '@/lib/queries/creators'

export async function GET(request: Request) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const { searchParams } = new URL(request.url)
    const data = await fetchCreatorAssignments(auth.supabase, {
      creatorId: searchParams.get('creatorId'),
      status: searchParams.get('status') || 'all',
      search: searchParams.get('search') || '',
    })
    return NextResponse.json(data)
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal Server Error' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const body = await request.json()
    const parsed = createAssignmentSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Validation failed' },
        { status: 400 }
      )
    }

    const { creator_id, product_id, variant_id, quantity, notes } = parsed.data
    const { supabase } = auth

    // Validate creator exists
    const { data: creator } = await supabase
      .from('creators')
      .select('id')
      .eq('id', creator_id)
      .single()
    if (!creator) {
      return NextResponse.json({ error: 'Creator not found' }, { status: 404 })
    }

    // Validate product & variant belong together
    const { data: variant } = await supabase
      .from('product_variants')
      .select('id, products_id')
      .eq('id', variant_id)
      .single()

    if (!variant || Number(variant.products_id) !== Number(product_id)) {
      return NextResponse.json(
        { error: 'Selected variant does not belong to the selected product' },
        { status: 400 }
      )
    }

    const now = new Date().toISOString()
    // Note: Do NOT modify product_variants.stock; Markline handles dispatch manually
    const { data: assignment, error } = await supabase
      .from('creator_product_assignments')
      .insert({
        creator_id,
        product_id,
        variant_id,
        quantity,
        status: 'assigned',
        assigned_at: now,
        notes: notes || null,
      })
      .select(
        `
        *,
        creators ( id, full_name, email ),
        product ( id, name, slug, isActive ),
        product_variants ( id, sku, colors, sizes, stock, image_url, products_id, is_active )
      `
      )
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    return NextResponse.json({ success: true, assignment }, { status: 201 })
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal Server Error' }, { status: 500 })
  }
}

