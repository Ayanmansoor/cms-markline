import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"

/**
 * Checks the Supabase Auth session and its ADMIN role. `response` carries any refreshed
 * Supabase cookies and must be returned when the request is let through.
 */
export async function checkSupabaseAdmin(request: NextRequest) {
  let response = NextResponse.next({
    request,
  })

  // Fast path: without a Supabase auth cookie there is no session to verify.
  const hasSupabaseAuthCookie = request.cookies.getAll().some(c => c.name.startsWith('sb-'))
  if (!hasSupabaseAuthCookie) {
    return { isAdmin: false, hasUser: false, response }
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({
            request,
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { isAdmin: false, hasUser: false, response }
  }

  // A user may have several role rows, so look for the ADMIN one.
  const { data: roles } = await supabase
    .from('user_roles')
    .select('role')
    .eq('user_id', user.id)
    .eq('role', 'ADMIN')
    .limit(1)

  return { isAdmin: Boolean(roles?.length), hasUser: true, response }
}
