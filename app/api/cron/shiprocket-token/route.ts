import { NextResponse } from 'next/server'
import { revalidateTag } from 'next/cache'
import { createClient } from '@supabase/supabase-js'
import { secretsMatch } from '@/lib/auth/internal-secret'

export const dynamic = 'force-dynamic'

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000
const REFRESH_AFTER_DAYS = 8 // 8 days after creation = 9th day morning (9:00 AM IST)
const TOKEN_TTL_DAYS = 10

function getIstDayNumber(date: Date): number {
  return Math.floor((date.getTime() + IST_OFFSET_MS) / DAY_MS)
}

export async function GET(request: Request) {
  try {
    const cronSecret = process.env.CRON_SECRET
    if (!cronSecret) {
      console.error('[Cron] CRON_SECRET is not configured; refusing to run.')
    }
    if (!cronSecret || !secretsMatch(request.headers.get('authorization'), `Bearer ${cronSecret}`)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const email = process.env.SHIPROCKET_API_EMAIL
    const password = process.env.SHIPROCKET_API_PASSWORD
    const apiUrl = process.env.SHIPROCKET_API_URL

    if (!email || !password || !apiUrl) {
      return NextResponse.json(
        {
          error:
            'SHIPROCKET_API_URL, SHIPROCKET_API_EMAIL, and SHIPROCKET_API_PASSWORD must be configured',
        },
        { status: 500 }
      )
    }

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { autoRefreshToken: false, persistSession: false } }
    )

    const { data: latest, error: fetchErr } = await supabase
      .from('shiprocket_token')
      .select('id, created_at')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (fetchErr) {
      return NextResponse.json({ error: fetchErr.message }, { status: 500 })
    }

    const now = new Date()
    if (latest?.created_at) {
      const daysSinceCreated =
        getIstDayNumber(now) - getIstDayNumber(new Date(latest.created_at))

      if (daysSinceCreated < REFRESH_AFTER_DAYS) {
        return NextResponse.json({
          success: true,
          refreshed: false,
          daysSinceCreated,
          nextRefreshInDays: REFRESH_AFTER_DAYS - daysSinceCreated,
        })
      }
    }

    const authRes = await fetch(`${apiUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })

    const authData = await authRes.json()
    if (!authRes.ok || !authData?.token) {
      return NextResponse.json(
        { error: authData?.message || 'Failed to authenticate with Shiprocket' },
        { status: authRes.status || 500 }
      )
    }

    const { error: deleteErr } = await supabase
      .from('shiprocket_token')
      .delete()
      .gt('id', 0)

    if (deleteErr) {
      return NextResponse.json({ error: deleteErr.message }, { status: 500 })
    }

    const expiresAt = new Date(now.getTime() + TOKEN_TTL_DAYS * DAY_MS).toISOString()
    const { data: inserted, error: insertErr } = await supabase
      .from('shiprocket_token')
      .insert({
        token_value: authData.token,
        expires_at: expiresAt,
      })
      .select()
      .single()

    if (insertErr) {
      return NextResponse.json({ error: insertErr.message }, { status: 500 })
    }

    revalidateTag('shiprocket-token', 'max')

    return NextResponse.json({
      success: true,
      refreshed: true,
      tokenId: inserted.id,
      expiresAt,
    })
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Internal Server Error' },
      { status: 500 }
    )
  }
}

