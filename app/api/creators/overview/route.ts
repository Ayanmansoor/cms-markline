import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth/require-admin'
import { fetchCreatorOverview } from '@/lib/queries/creators'

export async function GET(request: Request) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const { searchParams } = new URL(request.url)
    const data = await fetchCreatorOverview(auth.supabase, {
      range: searchParams.get('range') || '30d',
      from: searchParams.get('from'),
      to: searchParams.get('to'),
    })
    return NextResponse.json(data)
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal Server Error' }, { status: 500 })
  }
}
