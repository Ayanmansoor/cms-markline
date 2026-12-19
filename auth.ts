import NextAuth from 'next-auth'
import CredentialsProvider from 'next-auth/providers/credentials'
import { createClient } from '@supabase/supabase-js'
import { ADMIN_USER_ID_CLAIM, getAdminUserId } from '@/lib/auth/admin-session'
import { getServiceSupabaseClient, hasAdminRole } from '@/lib/auth/service-client'

const SESSION_MAX_AGE = 12 * 60 * 60 // 12 hours

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  session: { strategy: 'jwt', maxAge: SESSION_MAX_AGE },
  providers: [
    CredentialsProvider({
      name: 'Credentials',
      credentials: {
        email: { label: 'Email', type: 'text' },
        otp: { label: 'OTP', type: 'text' },
      },
      // This endpoint is public, so everything is verified here. Nothing the client
      // says about itself (role, id, "already verified") may be trusted.
      async authorize(credentials) {
        const email = typeof credentials?.email === 'string' ? credentials.email.trim().toLowerCase() : ''
        const otp = typeof credentials?.otp === 'string' ? credentials.otp.trim() : ''
        if (!email || !/^\d{6,10}$/.test(otp)) return null

        try {
          // verifyOtp() signs this client in, so it must not be shared or persisted.
          const otpClient = createClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.NEXT_PUBLIC_SUPABASE_KEY!,
            { auth: { autoRefreshToken: false, persistSession: false } }
          )
          const { data, error } = await otpClient.auth.verifyOtp({ email, token: otp, type: 'email' })
          if (error || !data.user) return null

          if (!(await hasAdminRole(getServiceSupabaseClient(), data.user.id))) return null

          return {
            id: data.user.id,
            email: data.user.email || email,
            name: 'Admin',
            role: 'admin',
          }
        } catch (err: any) {
          console.error('[Auth] Login check failed:', err?.message || err)
          return null
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.role = (user as any).role
        token[ADMIN_USER_ID_CLAIM] = user.id
      }
      // Returning null ends sessions that were not created by an OTP-verified login.
      return getAdminUserId(token) ? token : null
    },
    async session({ session, token }) {
      const adminUserId = getAdminUserId(token)
      if (session.user && adminUserId) {
        session.user.id = adminUserId
        ;(session.user as any).role = token.role
      }
      return session
    },
  },
  pages: {
    signIn: '/login',
  },
})
