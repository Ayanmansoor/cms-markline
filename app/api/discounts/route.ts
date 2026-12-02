import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth/require-admin'
import {
  DISCOUNT_CATEGORY_LABELS,
  discountPayloadSchema,
  formatProductCardDiscountLabel,
  normalizeDiscountWriteData,
  type DiscountCategory,
} from '@/lib/validations/discount'

export async function GET(request: Request) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const { searchParams } = new URL(request.url)
    const page = searchParams.get('page') ? parseInt(searchParams.get('page')!, 10) : 1
    const limit = searchParams.get('limit') ? parseInt(searchParams.get('limit')!, 10) : 10
    const statusFilter = searchParams.get('status') || 'all'
    const from = (page - 1) * limit
    const to = from + limit - 1

    const { supabase } = auth
    const { data: discounts, error } = await supabase
      .from('discounts')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    const now = new Date()

    const mappedDiscounts = (discounts || []).map((d: any) => {
      let status: 'Active' | 'Upcoming' | 'Expired' | 'Inactive' = 'Active'
      let statusDot = 'bg-emerald-500'
      let statusColor = 'text-emerald-600'
      let validityColor = 'text-emerald-500'

      const startDate = d.discount_start ? new Date(d.discount_start) : null
      const endDate = d.discount_end ? new Date(d.discount_end) : null
      const isActiveFlag = d.is_active !== false

      if (!isActiveFlag) {
        status = 'Inactive'
        statusDot = 'bg-slate-400'
        statusColor = 'text-slate-600'
        validityColor = 'text-slate-400'
      } else if (startDate && now < startDate) {
        status = 'Upcoming'
        statusDot = 'bg-blue-600'
        statusColor = 'text-blue-600'
        validityColor = 'text-blue-500'
      } else if (endDate && now > endDate) {
        status = 'Expired'
        statusDot = 'bg-red-500'
        statusColor = 'text-red-600'
        validityColor = 'text-red-500'
      }

      const formatDate = (dateStr: string | null) => {
        if (!dateStr) return ''
        return new Date(dateStr).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
        })
      }

      const validityMain =
        d.discount_start && d.discount_end
          ? `${formatDate(d.discount_start)} - ${formatDate(d.discount_end)}`
          : 'Ongoing'

      const validitySub =
        status === 'Active'
          ? 'Active'
          : status === 'Upcoming'
          ? 'Scheduled'
          : status === 'Inactive'
          ? 'Inactive'
          : 'Expired'

      const usageCount = d.usage || 0
      const totalCapacity = 2500
      const progress =
        status === 'Expired' ? 100 : Math.min(100, Math.round((usageCount / totalCapacity) * 100))

      const category = (d.discount_type || 'COUPON') as DiscountCategory

      return {
        id: d.discount_id,
        discount_id: d.discount_id,
        name: d.name || 'Unnamed Discount',
        code: d.code || null,
        discount_type: category,
        discount_type_label: DISCOUNT_CATEGORY_LABELS[category] || 'Coupon',
        payment_method: d.payment_method || null,
        is_active: isActiveFlag,
        show_on_product_card: Boolean(d.show_on_product_card),
        product_card_label: d.show_on_product_card
          ? formatProductCardDiscountLabel(d.discount_persent, Boolean(d.inPercent))
          : null,
        inPercent: Boolean(d.inPercent),
        discount_persent: Number(d.discount_persent || 0),
        discount_start: d.discount_start,
        discount_end: d.discount_end,
        type: d.inPercent ? 'PERCENTAGE' : 'FIXED AMOUNT',
        percentage: d.inPercent ? `${d.discount_persent}%` : `₹${d.discount_persent}`,
        validityMain,
        validitySub,
        validityColor,
        status,
        statusColor,
        statusDot,
        usage: usageCount,
        progress,
        progressColor:
          status === 'Active'
            ? 'bg-emerald-500'
            : status === 'Upcoming'
            ? 'bg-blue-500'
            : status === 'Inactive'
            ? 'bg-slate-400'
            : 'bg-red-500',
        user: d.user || null,
        limit_per_customer: !!d.limit_per_customer,
      }
    })

    let filteredDiscounts = mappedDiscounts
    if (statusFilter !== 'all') {
      filteredDiscounts = mappedDiscounts.filter(
        (d: any) => d.status.toLowerCase() === statusFilter.toLowerCase()
      )
    }

    const paginatedDiscounts = filteredDiscounts.slice(from, to + 1)

    const activeCount = mappedDiscounts.filter((d: any) => d.status === 'Active').length
    const upcomingCount = mappedDiscounts.filter((d: any) => d.status === 'Upcoming').length
    const totalUsage = (discounts || []).reduce((acc: number, curr: any) => acc + (curr.usage || 0), 0)

    return NextResponse.json({
      success: true,
      discounts: paginatedDiscounts,
      totalCount: filteredDiscounts.length,
      metrics: {
        activeCount,
        upcomingCount,
        totalUsage,
      },
    })
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const body = await request.json()
    const parsed = discountPayloadSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Validation failed' },
        { status: 400 }
      )
    }

    const insertData = {
      ...normalizeDiscountWriteData(parsed.data),
      usage: 0,
    }

    const { data, error } = await auth.supabase
      .from('discounts')
      .insert(insertData)
      .select()
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    return NextResponse.json({ success: true, discount: data })
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const { searchParams } = new URL(request.url)
    const id = searchParams.get('id')
    if (!id) {
      return NextResponse.json({ error: 'Missing discount ID' }, { status: 400 })
    }

    const { error } = await auth.supabase
      .from('discounts')
      .delete()
      .eq('discount_id', id)

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    return NextResponse.json({ success: true })
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 })
  }
}
