import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth/require-admin'
import { fetchCreatorAttributedOrders } from '@/lib/queries/creators'

export async function GET(request: Request) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const { searchParams } = new URL(request.url)
    const data = await fetchCreatorAttributedOrders(auth.supabase, {
      creatorId: searchParams.get('creatorId'),
      referralLinkId: searchParams.get('referralLinkId'),
      paymentStatus: searchParams.get('paymentStatus') || 'all',
      fulfillmentStatus: searchParams.get('fulfillmentStatus') || 'all',
      returnStatus: searchParams.get('returnStatus') || 'all',
      from: searchParams.get('from'),
      to: searchParams.get('to'),
      page: parseInt(searchParams.get('page') || '1', 10),
      limit: parseInt(searchParams.get('limit') || '20', 10),
    })
    return NextResponse.json(data)
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal Server Error' }, { status: 500 })
  }
}
