import { NextResponse } from 'next/server'
import { redirect } from 'next/navigation'
import { auth } from '@/auth'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export interface AdminAuthSuccess {
  authorized: true
  userId: string
  email: string | undefined
  supabase: SupabaseClient
}

export interface AdminAuthFailure {
  authorized: false
  response: NextResponse
}

/**
 * Verifies that the incoming request is from an authenticated CMS ADMIN user
 * (supporting both NextAuth OTP sessions from `@/auth` and Supabase Auth sessions)
 * and returns a privileged Supabase client for server-side operations.
 */
export async function requireAdmin(): Promise<AdminAuthSuccess | AdminAuthFailure> {
  try {
    // 1. Check NextAuth session (primary CMS OTP login flow)
    const nextAuthSession = await auth()
    if (nextAuthSession?.user && (nextAuthSession.user as any).role === 'admin') {
      return {
        authorized: true,
        userId: nextAuthSession.user.id || nextAuthSession.user.email || 'admin',
        email: nextAuthSession.user.email || undefined,
        supabase: getServiceSupabaseClient(),
      }
    }

    // 2. Fallback: Check Supabase Auth session + user_roles table
    const authClient = await createServerClient()
    const {
      data: { user },
      error: authError,
    } = await authClient.auth.getUser()

    if (authError || !user) {
      return {
        authorized: false,
        response: NextResponse.json(
          { error: 'Unauthorized: Authentication required' },
          { status: 401 }
        ),
      }
    }

    const { data: roleData, error: roleError } = await authClient
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id)
      .single()

    if (roleError || roleData?.role !== 'ADMIN') {
      return {
        authorized: false,
        response: NextResponse.json(
          { error: 'Forbidden: Admin access required' },
          { status: 403 }
        ),
      }
    }

    return {
      authorized: true,
      userId: user.id,
      email: user.email,
      supabase: getServiceSupabaseClient(),
    }
  } catch (err: any) {
    return {
      authorized: false,
      response: NextResponse.json(
        { error: err?.message || 'Authentication check failed' },
        { status: 500 }
      ),
    }
  }
}

/**
 * Returns a Supabase client using the service role key (server-side only).
 */
export function getServiceSupabaseClient(): SupabaseClient {
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!serviceRoleKey) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY is not configured')
  }
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  })
}

/**
 * Server Component helper: verifies admin session and redirects to /login if unauthorized.
 */
export async function requireAdminPage(): Promise<{
  userId: string
  email: string | undefined
  supabase: SupabaseClient
}> {
  const result = await requireAdmin()
  if (!result.authorized) {
    redirect('/login')
  }
  return {
    userId: result.userId,
    email: result.email,
    supabase: result.supabase,
  }
}
