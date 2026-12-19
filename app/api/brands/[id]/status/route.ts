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

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const { id } = await params
    const supabase = await getSupabaseClient()
    const body = await request.json()

    const { isActive, is_active } = body
    const activeVal = typeof isActive === 'boolean'
      ? isActive
      : (typeof is_active === 'boolean' ? is_active : false)

    // First attempt to update isActive
    let { data, error } = await supabase
      .from('brands')
      .update({ isActive: activeVal })
      .eq('id', id)
      .select()
      .single()

    // If the database column is named 'is_active', fallback to it
    if (error && (error.message?.includes('column "isActive" does not exist') || error.code === '42703')) {
      const fallback = await supabase
        .from('brands')
        .update({ is_active: activeVal })
        .eq('id', id)
        .select()
        .single()
      data = fallback.data
      error = fallback.error
    }

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    return NextResponse.json({ success: true, brand: data })
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 })
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  return PATCH(request, context)
}

