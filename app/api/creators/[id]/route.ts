import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth/require-admin'
import { updateCreatorSchema } from '@/lib/validations/creator'
import { fetchCreatorDetail } from '@/lib/queries/creators'

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const { id } = await params
    const data = await fetchCreatorDetail(auth.supabase, id)
    if (!data) {
      return NextResponse.json({ error: 'Creator not found' }, { status: 404 })
    }
    return NextResponse.json(data)
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal Server Error' }, { status: 500 })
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
    const body = await request.json()
    const parsed = updateCreatorSchema.safeParse(body)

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
        .neq('id', id)
        .maybeSingle()
      if (existingEmail) {
        return NextResponse.json({ error: 'Another creator already uses this email' }, { status: 400 })
      }
    }

    if (payload.phone) {
      const { data: existingPhone } = await supabase
        .from('creators')
        .select('id')
        .eq('phone', payload.phone)
        .neq('id', id)
        .maybeSingle()
      if (existingPhone) {
        return NextResponse.json({ error: 'Another creator already uses this phone' }, { status: 400 })
      }
    }

    const updateData: Record<string, any> = {
      updated_at: new Date().toISOString(),
    }
    if (payload.full_name !== undefined) updateData.full_name = payload.full_name
    if (payload.email !== undefined) updateData.email = payload.email || null
    if (payload.phone !== undefined) updateData.phone = payload.phone || null
    if (payload.instagram_url !== undefined) updateData.instagram_url = payload.instagram_url || null
    if (payload.youtube_url !== undefined) updateData.youtube_url = payload.youtube_url || null
    if (payload.profile_image !== undefined) updateData.profile_image = payload.profile_image || null
    if (payload.status !== undefined) updateData.status = payload.status
    if (payload.admin_notes !== undefined) updateData.admin_notes = payload.admin_notes || null

    const { data: creator, error } = await supabase
      .from('creators')
      .update(updateData)
      .eq('id', id)
      .select()
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    return NextResponse.json({ success: true, creator })
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal Server Error' }, { status: 500 })
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return PUT(request, context)
}

