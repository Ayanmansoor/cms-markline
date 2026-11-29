import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth/require-admin'
import { createCreatorSchema } from '@/lib/validations/creator'
import { fetchCreatorsList } from '@/lib/queries/creators'

export async function GET(request: Request) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const { searchParams } = new URL(request.url)
    const data = await fetchCreatorsList(auth.supabase, {
      page: parseInt(searchParams.get('page') || '1', 10),
      limit: parseInt(searchParams.get('limit') || '10', 10),
      search: searchParams.get('search') || '',
      status: searchParams.get('status') || 'all',
      sortBy: searchParams.get('sortBy') || 'created_at',
      sortOrder: searchParams.get('sortOrder') || 'desc',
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
    const parsed = createCreatorSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Validation failed' },
        { status: 400 }
      )
    }

    const payload = parsed.data
    const { supabase } = auth

    if (payload.email) {
      const { data: existingEmail } = await supabase
        .from('creators')
        .select('id')
        .eq('email', payload.email)
        .maybeSingle()
      if (existingEmail) {
        return NextResponse.json({ error: 'A creator with this email already exists' }, { status: 400 })
      }
    }

    if (payload.phone) {
      const { data: existingPhone } = await supabase
        .from('creators')
        .select('id')
        .eq('phone', payload.phone)
        .maybeSingle()
      if (existingPhone) {
        return NextResponse.json({ error: 'A creator with this phone number already exists' }, { status: 400 })
      }
    }

    const { data: creator, error } = await supabase
      .from('creators')
      .insert({
        full_name: payload.full_name,
        email: payload.email || null,
        phone: payload.phone || null,
        instagram_url: payload.instagram_url || null,
        youtube_url: payload.youtube_url || null,
        profile_image: payload.profile_image || null,
        status: payload.status || 'approved',
        admin_notes: payload.admin_notes || null,
      })
      .select()
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    return NextResponse.json({ success: true, creator }, { status: 201 })
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal Server Error' }, { status: 500 })
  }
}
