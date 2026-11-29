import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth/require-admin'
import { fetchCreatorCommissions } from '@/lib/queries/creators'

export async function GET(request: Request) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const { searchParams } = new URL(request.url)
    const data = await fetchCreatorCommissions(auth.supabase, {
      creatorId: searchParams.get('creatorId'),
      status: searchParams.get('status') || 'all',
      search: searchParams.get('search') || '',
      page: parseInt(searchParams.get('page') || '1', 10),
      limit: parseInt(searchParams.get('limit') || '20', 10),
    })
    return NextResponse.json(data)
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal Server Error' }, { status: 500 })
  }
}
