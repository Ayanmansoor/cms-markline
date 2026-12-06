import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth/require-admin'
import {
  formatCouponDiscountLabel,
  getCouponLifecycleStatus,
  getCouponUsageCount,
} from '@/lib/creator/coupon'

export async function GET(request: Request) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const { searchParams } = new URL(request.url)
    const rawType = (searchParams.get('coupon_type') || 'CREATOR').trim().toUpperCase()
    const search = (searchParams.get('search') || '').trim().toLowerCase()

    let query = auth.supabase
      .from('coupons')
      .select(
        'coupon_id, code, title, description, coupon_type, discount_type, discount_value, minimum_order_amount, maximum_discount_amount, usage_limit, per_user_limit, starts_at, expires_at, is_active'
      )
      .eq('is_active', true)
      .order('created_at', { ascending: false })

    if (rawType !== 'ALL') {
      query = query.eq('coupon_type', rawType)
    }

    const { data: coupons, error } = await query
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    const now = new Date()
    const available: any[] = []

    for (const c of coupons || []) {
      const status = getCouponLifecycleStatus(c, now)
      if (status !== 'active') continue

      if (search) {
        const hay = `${c.title || ''} ${c.code || ''}`.toLowerCase()
        if (!hay.includes(search)) continue
      }

      if (c.usage_limit && Number(c.usage_limit) > 0) {
        const used = await getCouponUsageCount(auth.supabase, c.code)
        if (used >= Number(c.usage_limit)) continue
      }

      available.push({
        ...c,
        status,
        discount_label: formatCouponDiscountLabel(c),
      })
    }

    return NextResponse.json({
      success: true,
      coupons: available,
    })
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Internal Server Error' },
      { status: 500 }
    )
  }
}

