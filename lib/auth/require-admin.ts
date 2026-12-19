import { cache } from 'react'
import { NextResponse } from 'next/server'
import { redirect } from 'next/navigation'
import { auth } from '@/auth'
import { isUserId } from '@/lib/auth/admin-session'
import { getServiceSupabaseClient, hasAdminRole } from '@/lib/auth/service-client'
import { createClient as createServerClient } from '@/lib/supabase/server'
import type { SupabaseClient } from '@supabase/supabase-js'

export { getServiceSupabaseClient }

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

type AdminCheck =
  | { status: 200; userId: string; email: string | undefined; supabase: SupabaseClient }
  | { status: 401 | 403 | 500; error: string }

// `cache` shares the result within one Server Component render only, never across requests.
const checkAdmin = cache(async (): Promise<AdminCheck> => {
  try {
    const supabase = getServiceSupabaseClient()

    // 1. NextAuth session (primary CMS OTP login flow). `user.id` is only set for
    // OTP-verified sessions, and the role is re-read so removing it takes effect at once.
    const session = await auth()
    const sessionUserId = session?.user?.id
    const hasSession = isUserId(sessionUserId)
    if (hasSession && (await hasAdminRole(supabase, sessionUserId))) {
      return {
        status: 200,
        userId: sessionUserId,
        email: session?.user?.email || undefined,
        supabase,
      }
    }

    // 2. Fallback: Supabase Auth session
    const authClient = await createServerClient()
    const {
      data: { user },
    } = await authClient.auth.getUser()

    if (user && (await hasAdminRole(supabase, user.id))) {
      return { status: 200, userId: user.id, email: user.email, supabase }
    }

    return user || hasSession
      ? { status: 403, error: 'Forbidden: Admin access required' }
      : { status: 401, error: 'Unauthorized: Authentication required' }
  } catch (err: any) {
    // Let Next.js handle its own control-flow errors (dynamic rendering bailout).
    if (typeof err?.digest === 'string') throw err
    console.error('[requireAdmin] Authentication check failed:', err?.message || err)
    return { status: 500, error: 'Authentication check failed' }
  }
})

/**
 * Verifies that the incoming request is from an authenticated CMS ADMIN user
 * (supporting both NextAuth OTP sessions from `@/auth` and Supabase Auth sessions)
 * and returns a privileged Supabase client for server-side operations.
 */
export async function requireAdmin(): Promise<AdminAuthSuccess | AdminAuthFailure> {
  const result = await checkAdmin()
  if (result.status !== 200) {
    return {
      authorized: false,
      response: NextResponse.json({ error: result.error }, { status: result.status }),
    }
  }
  return {
    authorized: true,
    userId: result.userId,
    email: result.email,
    supabase: result.supabase,
  }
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
