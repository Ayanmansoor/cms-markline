import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth/require-admin'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { createClient } from '@supabase/supabase-js'

async function getSupabaseClient() {
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (serviceRoleKey) {
    return createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      serviceRoleKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false
        }
      }
    )
  }
  return await createServerClient()
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const { id } = await params
    const supabase = await getSupabaseClient()

    const { data, error } = await supabase
      .from('HomeBanner')
      .select('*')
      .eq('id', id)
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    return NextResponse.json({ success: true, banner: data })
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 })
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const { id } = await params
    const supabase = await getSupabaseClient()

    const { error } = await supabase
      .from('HomeBanner')
      .delete()
      .eq('id', id)

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    return NextResponse.json({ success: true })
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 })
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const { id } = await params
    const supabase = await getSupabaseClient()
    const body = await request.json()

    const { name, image_url, url, slug, isMobile, isEnable, collection_id, home_promotional, is_promotion } = body

    const updatePayload: any = {}
    if (name !== undefined) updatePayload.name = name
    if (image_url !== undefined) updatePayload.image_url = image_url || null
    if (url !== undefined) updatePayload.url = url || null
    if (slug !== undefined) updatePayload.slug = slug || null
    if (isMobile !== undefined) updatePayload.isMobile = isMobile === true || isMobile === 'true'
    if (isEnable !== undefined) updatePayload.isEnable = isEnable === true || isEnable === 'true'
    if (collection_id !== undefined) {
      updatePayload.collection_id = collection_id ? parseInt(collection_id.toString(), 10) : null
    }
    if (is_promotion !== undefined || home_promotional !== undefined) {
      updatePayload.is_promotion = is_promotion !== undefined
        ? (is_promotion === true || is_promotion === 'true')
        : (home_promotional === true || home_promotional === 'true')
    }
    if (body.Is_multiple !== undefined || body.is_multiple !== undefined) {
      updatePayload.Is_multiple = body.Is_multiple || body.is_multiple
    }

    const { data, error } = await supabase
      .from('HomeBanner')
      .update(updatePayload)
      .eq('id', id)
      .select()
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    return NextResponse.json({ success: true, banner: data })
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 })
  }
}
