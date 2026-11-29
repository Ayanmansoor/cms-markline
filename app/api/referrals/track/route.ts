import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { getServiceSupabaseClient } from '@/lib/auth/require-admin'
import {
  REFERRAL_COOKIE_NAME,
  generateVisitorToken,
  hashVisitorToken,
} from '@/lib/creator/attribution'
import { decryptReferralToken } from '@/lib/creator/referral-token'
import { STOREFRONT_BASE_URL } from '@/lib/validations/creator'

const ALLOWED_ORIGINS = Array.from(
  new Set(['https://shopmarkline.in', 'https://www.shopmarkline.in', STOREFRONT_BASE_URL])
)

function buildCorsHeaders(origin: string | null) {
  const allowOrigin =
    origin && ALLOWED_ORIGINS.includes(origin) ? origin : STOREFRONT_BASE_URL
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Credentials': 'true',
  }
}

export async function OPTIONS(request: Request) {
  const origin = request.headers.get('origin')
  return new NextResponse(null, { status: 204, headers: buildCorsHeaders(origin) })
}

/**
 * Storefront Referral Click Endpoint:
 * Validates active referral code + active creator, hashes visitor token (SHA-256),
 * records click in `creator_referral_clicks`, and sets an HttpOnly first-party cookie.
 */
export async function POST(request: Request) {
  const origin = request.headers.get('origin')
  const corsHeaders = buildCorsHeaders(origin)

  try {
    const body = await request.json()
    const rawRt = (body?.rt || body?.token || '').toString().trim()
    let rawCode = (body?.rc || body?.ref || body?.referral_code || '').toString().trim().toUpperCase()
    let tokenAssignmentId: string | null = null
    let tokenCreatorId: string | null = null

    if (rawRt) {
      const decrypted = decryptReferralToken(rawRt)
      if (!decrypted) {
        return NextResponse.json(
          { success: false, error: 'Invalid or tampered referral token' },
          { status: 400, headers: corsHeaders }
        )
      }
      rawCode = decrypted.rc.trim().toUpperCase()
      tokenAssignmentId = decrypted.ass
      tokenCreatorId = decrypted.ci || null
    }

    const landingUrl = (body?.landing_url || '').toString().trim().slice(0, 500) || null
    const rawUserId = typeof body?.user_id === 'string' ? body.user_id.trim() : ''
    const userId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawUserId)
      ? rawUserId
      : null

    if (!rawCode) {
      return NextResponse.json(
        { success: false, error: 'Referral token or code is required' },
        { status: 400, headers: corsHeaders }
      )
    }

    const supabase = getServiceSupabaseClient()

    const { data: link, error: linkErr } = await supabase
      .from('creator_referral_links')
      .select(
        `
        id,
        assignment_id,
        attribution_days,
        is_active,
        creator_product_assignments!inner (
          id,
          creator_id,
          creators!inner ( id, status )
        )
      `
      )
      .eq('referral_code', rawCode)
      .maybeSingle()

    if (linkErr || !link) {
      return NextResponse.json(
        { success: false, error: 'Invalid referral code' },
        { status: 404, headers: corsHeaders }
      )
    }

    const assignment = (link as any).creator_product_assignments
    const creator = assignment?.creators
    const creatorId = assignment?.creator_id
    if (
      (tokenAssignmentId && link.assignment_id !== tokenAssignmentId) ||
      (tokenCreatorId && creatorId !== tokenCreatorId)
    ) {
      return NextResponse.json(
        { success: false, error: 'Referral token mismatch' },
        { status: 400, headers: corsHeaders }
      )
    }
    if (!link.is_active || !creatorId || !creator || creator.status !== 'approved') {
      return NextResponse.json(
        { success: false, error: 'Referral link is inactive' },
        { status: 400, headers: corsHeaders }
      )
    }

    const cookieStore = await cookies()
    const existingToken = cookieStore.get(REFERRAL_COOKIE_NAME)?.value
    const rawToken = existingToken || generateVisitorToken()
    const tokenHash = hashVisitorToken(rawToken)

    const attributionDays = Number(link.attribution_days || 30)
    const clickedAt = new Date()
    const expiresAt = new Date(clickedAt.getTime() + attributionDays * 24 * 60 * 60 * 1000)

    const { error: insertErr } = await supabase.from('creator_referral_clicks').insert({
      creator_id: creatorId,
      referral_link_id: link.id,
      visitor_token_hash: tokenHash,
      clicked_at: clickedAt.toISOString(),
      expires_at: expiresAt.toISOString(),
      landing_url: landingUrl,
      user_id: userId,
    })

    if (insertErr) {
      return NextResponse.json(
        { success: false, error: insertErr.message },
        { status: 500, headers: corsHeaders }
      )
    }

    const response = NextResponse.json(
      { success: true, attribution_days: attributionDays },
      { status: 201, headers: corsHeaders }
    )

    response.cookies.set(REFERRAL_COOKIE_NAME, rawToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: attributionDays * 24 * 60 * 60,
    })

    return response
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Internal Server Error' },
      { status: 500, headers: corsHeaders }
    )
  }
}

