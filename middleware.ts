import { NextResponse, type NextRequest } from 'next/server'
import { getToken } from 'next-auth/jwt'
import { getAdminUserId } from '@/lib/auth/admin-session'
import { checkSupabaseAdmin } from '@/lib/supabase/middleware'

/**
 * Deny by default: everything needs an admin session except these paths.
 * Each API route listed here does its own check (NextAuth, internal secret or cron secret);
 * every other API route also calls requireAdmin(), which re-reads the role from the database.
 */
const PUBLIC_PATHS = [
  /^\/login$/,
  /^\/api\/auth\/(?:session|csrf|providers|signin|signout|error|verify-request|callback)(?:\/|$)/,
  /^\/api\/auth\/otp\/send$/,
  /^\/api\/referrals\/(?:track|attribute)$/,
  /^\/api\/cron\/[^/]+$/,
  /^\/api\/orders\/[^/]+\/cancel$/,
]

const SESSION_COOKIES = ['__Secure-authjs.session-token', 'authjs.session-token']

/** Checks signature, expiry and the OTP-login claim; a cookie merely existing is not enough. */
async function hasVerifiedNextAuthSession(request: NextRequest): Promise<boolean> {
  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET
  if (!secret) return false

  // Pass only the cookies: getToken() would otherwise also accept an Authorization header.
  const req = { headers: { cookie: request.headers.get('cookie') ?? '' } }
  for (const cookieName of SESSION_COOKIES) {
    const token = await getToken({ req, secret, cookieName })
    if (getAdminUserId(token)) return true
  }
  return false
}

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname

  if (PUBLIC_PATHS.some((path) => path.test(pathname)) || pathname.startsWith('/_next/')) {
    return NextResponse.next()
  }

  if (await hasVerifiedNextAuthSession(request)) {
    return NextResponse.next()
  }

  const { isAdmin, hasUser, response } = await checkSupabaseAdmin(request)
  if (isAdmin) return response

  if (pathname === '/api' || pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 })
  }

  const url = request.nextUrl.clone()
  url.pathname = '/login'
  url.search = hasUser ? '?error=unauthorized' : ''
  return NextResponse.redirect(url)
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * Feel free to modify this pattern to include more paths.
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
    // API paths are always matched, even when an id ends in an image extension.
    '/api/:path*',
  ],
}
