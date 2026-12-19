import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth/require-admin'
import { cookies } from 'next/headers'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { createClient } from '@supabase/supabase-js'
import { shiprocketFetch } from '@/lib/shiprocket'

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



export async function GET() {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    // Call shiprocket courier list API
    const courierRes = await shiprocketFetch('/courier/courierListWithCounts')

    const courierData = await courierRes.json().catch(() => ({}))

    if (!courierRes.ok) {
      console.error(`[Couriers] Shiprocket answered HTTP ${courierRes.status}`)
      return NextResponse.json({ error: courierData.message || 'Failed to fetch couriers from Shiprocket' }, { status: 502 })
    }

    // Set cookie on response
    const response = NextResponse.json({ success: true, couriers: courierData })
    return response
  } catch (err: any) {
    console.error('[Couriers] Shiprocket call failed:', err?.message || 'unknown error')
    return NextResponse.json({ error: err.message || 'Internal Server Error' }, { status: 500 })
  }
}
