import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { getServiceSupabaseClient } from '@/lib/auth/require-admin'
import { attributeOrderToCreator, REFERRAL_COOKIE_NAME } from '@/lib/creator/attribution'

/**
 * Checkout Attribution Endpoint:
 * Called server-side after an order is created on the storefront.
 * Reads the secure visitor cookie (or server-forwarded x-visitor-token) and
 * attributes the order to the latest valid creator click.
 */
export async function POST(request: Request) {
  try {
    const internalSecret = process.env.CREATOR_ATTRIBUTION_SECRET || process.env.AUTH_SECRET
    const providedSecret = request.headers.get('x-internal-secret')
    if (internalSecret && providedSecret !== internalSecret) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const orderId = body?.order_id
    if (!orderId) {
      return NextResponse.json({ error: 'order_id is required' }, { status: 400 })
    }

    const cookieStore = await cookies()
    const visitorToken =
      request.headers.get('x-visitor-token') ||
      cookieStore.get(REFERRAL_COOKIE_NAME)?.value ||
      null

    const supabase = getServiceSupabaseClient()
    const result = await attributeOrderToCreator(supabase, orderId, visitorToken)

    return NextResponse.json({ success: true, ...result })
  } catch (err: any) {
    // Never fail checkout due to referral attribution errors
    return NextResponse.json({ success: false, attributed: false, reason: err?.message })
  }
}

