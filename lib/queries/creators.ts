import type { SupabaseClient } from '@supabase/supabase-js'
import { evaluateCommissionEligibility } from '@/lib/creator/commission'
import { formatCouponDiscountLabel, getCouponLifecycleStatus } from '@/lib/creator/coupon'

/**
 * delivered_at of each order's forward shipment (the newest one that has it), keyed by order id.
 * Commission windows start here, not at orders.updated_at, which moves on every edit.
 */
export async function fetchForwardDeliveredAt(
  supabase: SupabaseClient,
  orderIds: string[]
): Promise<Map<string, string>> {
  const deliveredAt = new Map<string, string>()
  const ids = Array.from(new Set(orderIds.filter(Boolean)))
  if (ids.length === 0) return deliveredAt
  const { data, error } = await supabase
    .from('shipments')
    .select('order_id, delivered_at')
    .in('order_id', ids)
    .eq('shipment_type', 'Forward')
    .not('delivered_at', 'is', null)
    .order('delivered_at', { ascending: false })
  if (error) {
    console.error('[Creators] Could not read shipment delivery dates:', error.message)
    return deliveredAt
  }
  for (const row of data || []) {
    if (row.delivered_at && !deliveredAt.has(row.order_id)) deliveredAt.set(row.order_id, row.delivered_at)
  }
  return deliveredAt
}

function getDateBounds(range: string | null, fromParam: string | null, toParam: string | null) {
  const now = new Date()
  let fromDate: Date | null = null
  const toDate = new Date(now)
  toDate.setHours(23, 59, 59, 999)

  if (range === 'today') {
    fromDate = new Date(now)
    fromDate.setHours(0, 0, 0, 0)
  } else if (range === '7d') {
    fromDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
    fromDate.setHours(0, 0, 0, 0)
  } else if (range === '30d') {
    fromDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
    fromDate.setHours(0, 0, 0, 0)
  } else if (range === '90d') {
    fromDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000)
    fromDate.setHours(0, 0, 0, 0)
  } else if (range === 'custom' && fromParam) {
    fromDate = new Date(fromParam)
    fromDate.setHours(0, 0, 0, 0)
    if (toParam) {
      toDate.setTime(new Date(toParam).getTime())
      toDate.setHours(23, 59, 59, 999)
    }
  }

  return {
    fromIso: fromDate ? fromDate.toISOString() : null,
    toIso: toDate.toISOString(),
  }
}

export async function fetchCreatorOverview(
  supabase: SupabaseClient,
  params: { range?: string | null; from?: string | null; to?: string | null } = {}
) {
  const { fromIso, toIso } = getDateBounds(
    params.range || '30d',
    params.from || null,
    params.to || null
  )

  const [
    { data: creatorsData, error: cErr },
    { data: assignmentsData, error: aErr },
    { data: linksData, error: lErr },
  ] = await Promise.all([
    supabase.from('creators').select('id, full_name, status, created_at'),
    supabase.from('creator_product_assignments').select('id, status, quantity'),
    supabase.from('creator_referral_links').select('id, is_active'),
  ])

  if (cErr || aErr || lErr) {
    throw new Error(cErr?.message || aErr?.message || lErr?.message || 'Failed to fetch overview')
  }

  let attrQuery = supabase
    .from('creator_order_attributions')
    .select(
      `
      id,
      creator_id,
      attributed_at,
      orders (
        id,
        subtotal,
        discount_amount,
        grand_total,
        fulfillment_status,
        return_status,
        refund_status,
        payment_status
      ),
      creators (
        id,
        full_name
      )
    `
    )
    .lte('attributed_at', toIso)
    .order('attributed_at', { ascending: true })

  if (fromIso) attrQuery = attrQuery.gte('attributed_at', fromIso)

  let commQuery = supabase
    .from('creator_commissions')
    .select('id, creator_id, order_id, commission_base, commission_amount, status, created_at')
    .lte('created_at', toIso)

  if (fromIso) commQuery = commQuery.gte('created_at', fromIso)

  const [{ data: attributions, error: attrErr }, { data: commissions, error: commErr }] =
    await Promise.all([attrQuery, commQuery])

  if (attrErr) throw new Error(attrErr.message)
  if (commErr) throw new Error(commErr.message)

  let grossOrderValue = 0
  let netEligibleRevenue = 0
  let validOrdersCount = 0

  const dailyMap = new Map<
    string,
    { date: string; grossRevenue: number; netRevenue: number; orders: number; commission: number }
  >()
  const topCreatorMap = new Map<
    string,
    { creatorId: string; name: string; orders: number; netRevenue: number; grossRevenue: number; commission: number }
  >()

  for (const attr of (attributions || []) as any[]) {
    const order = attr.orders
    if (!order) continue

    const fulfillment = (order.fulfillment_status || '').toLowerCase()
    const refund = (order.refund_status || '').toLowerCase()
    const returnSt = (order.return_status || '').toLowerCase()
    const isCancelledOrRefunded =
      fulfillment === 'cancelled' || refund === 'refunded' || returnSt === 'returned'

    const gross = Number(order.grand_total || 0)
    const net = Math.max(0, Number(order.subtotal || 0) - Number(order.discount_amount || 0))

    if (!isCancelledOrRefunded) {
      validOrdersCount += 1
      grossOrderValue += gross
      netEligibleRevenue += net

      const dayKey = new Date(attr.attributed_at).toISOString().slice(0, 10)
      const existingDay = dailyMap.get(dayKey) || {
        date: dayKey,
        grossRevenue: 0,
        netRevenue: 0,
        orders: 0,
        commission: 0,
      }
      existingDay.grossRevenue += gross
      existingDay.netRevenue += net
      existingDay.orders += 1
      dailyMap.set(dayKey, existingDay)

      const cId = attr.creator_id
      const cName = attr.creators?.full_name || 'Unknown Creator'
      const existingCreator = topCreatorMap.get(cId) || {
        creatorId: cId,
        name: cName,
        orders: 0,
        netRevenue: 0,
        grossRevenue: 0,
        commission: 0,
      }
      existingCreator.orders += 1
      existingCreator.grossRevenue += gross
      existingCreator.netRevenue += net
      topCreatorMap.set(cId, existingCreator)
    }
  }

  let pendingCommission = 0
  let approvedCommission = 0
  let paidCommission = 0
  const commissionDistributionMap: Record<string, { status: string; amount: number; count: number }> = {
    pending: { status: 'Pending', amount: 0, count: 0 },
    on_hold: { status: 'On Hold', amount: 0, count: 0 },
    approved: { status: 'Approved', amount: 0, count: 0 },
    paid: { status: 'Paid', amount: 0, count: 0 },
    rejected: { status: 'Rejected', amount: 0, count: 0 },
    reversed: { status: 'Reversed', amount: 0, count: 0 },
  }

  for (const comm of commissions || []) {
    const amt = Number(comm.commission_amount || 0)
    const st = comm.status || 'pending'
    if (st === 'pending' || st === 'on_hold') pendingCommission += amt
    if (st === 'approved') approvedCommission += amt
    if (st === 'paid') paidCommission += amt

    if (commissionDistributionMap[st]) {
      commissionDistributionMap[st].amount += amt
      commissionDistributionMap[st].count += 1
    }

    if (st !== 'rejected' && st !== 'reversed') {
      const dayKey = new Date(comm.created_at).toISOString().slice(0, 10)
      const dayEntry = dailyMap.get(dayKey)
      if (dayEntry) dayEntry.commission += amt
      const creatorEntry = topCreatorMap.get(comm.creator_id)
      if (creatorEntry) creatorEntry.commission += amt
    }
  }

  const totalCreators = creatorsData?.length || 0
  const activeCreators = creatorsData?.filter((c) => c.status === 'approved').length || 0
  const totalAssignedProducts =
    assignmentsData?.filter((a) => a.status !== 'cancelled').reduce((acc, a) => acc + Number(a.quantity || 1), 0) || 0
  const activeReferralLinks = linksData?.filter((l) => l.is_active).length || 0

  return {
    success: true,
    summary: {
      totalCreators,
      activeCreators,
      totalAssignedProducts,
      activeReferralLinks,
      totalAttributedOrders: validOrdersCount,
      grossOrderValue: Math.round(grossOrderValue * 100) / 100,
      netEligibleRevenue: Math.round(netEligibleRevenue * 100) / 100,
      pendingCommission: Math.round(pendingCommission * 100) / 100,
      approvedCommission: Math.round(approvedCommission * 100) / 100,
      paidCommission: Math.round(paidCommission * 100) / 100,
    },
    charts: {
      timeSeries: Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
      topCreators: Array.from(topCreatorMap.values())
        .sort((a, b) => b.netRevenue - a.netRevenue)
        .slice(0, 8),
      commissionDistribution: Object.values(commissionDistributionMap).filter(
        (d) => d.count > 0 || d.amount > 0
      ),
    },
  }
}

export async function fetchCreatorsList(
  supabase: SupabaseClient,
  params: {
    page?: number
    limit?: number
    search?: string
    status?: string
    sortBy?: string
    sortOrder?: string
  } = {}
) {
  const page = Math.max(1, params.page || 1)
  const limit = Math.min(100, Math.max(1, params.limit || 10))
  const search = (params.search || '').trim()
  const status = params.status || 'all'
  const sortBy = params.sortBy || 'created_at'
  const sortAsc = params.sortOrder === 'asc'

  const from = (page - 1) * limit
  const to = from + limit - 1

  let query = supabase.from('creators').select('*', { count: 'exact' })
  if (status !== 'all') query = query.eq('status', status)
  if (search) {
    query = query.or(
      `full_name.ilike.%${search}%,email.ilike.%${search}%,phone.ilike.%${search}%,instagram_url.ilike.%${search}%`
    )
  }

  const allowedSortCols = ['full_name', 'created_at', 'status']
  const safeSortBy = allowedSortCols.includes(sortBy) ? sortBy : 'created_at'
  query = query.order(safeSortBy, { ascending: sortAsc }).range(from, to)

  const { data: creators, error, count } = await query
  if (error) throw new Error(error.message)

  const creatorIds = (creators || []).map((c) => c.id)
  const assignmentCountMap = new Map<string, number>()
  const linkCountMap = new Map<string, number>()
  const orderCountMap = new Map<string, number>()
  const revenueMap = new Map<string, number>()

  if (creatorIds.length > 0) {
    const [{ data: assignments }, { data: links }, { data: attributions }] = await Promise.all([
      supabase.from('creator_product_assignments').select('creator_id, status').in('creator_id', creatorIds),
      supabase
        .from('creator_referral_links')
        .select('id, creator_product_assignments!inner(creator_id)')
        .in('creator_product_assignments.creator_id', creatorIds),
      supabase
        .from('creator_order_attributions')
        .select('creator_id, orders(subtotal, discount_amount, fulfillment_status, refund_status, return_status)')
        .in('creator_id', creatorIds),
    ])

    for (const a of assignments || []) {
      if (a.status !== 'cancelled') {
        assignmentCountMap.set(a.creator_id, (assignmentCountMap.get(a.creator_id) || 0) + 1)
      }
    }
    for (const l of (links || []) as any[]) {
      const cId = l.creator_product_assignments?.creator_id
      if (cId) linkCountMap.set(cId, (linkCountMap.get(cId) || 0) + 1)
    }
    for (const attr of (attributions || []) as any[]) {
      const order = attr.orders
      if (!order) continue
      const isCancelledOrRefunded =
        (order.fulfillment_status || '').toLowerCase() === 'cancelled' ||
        (order.refund_status || '').toLowerCase() === 'refunded' ||
        (order.return_status || '').toLowerCase() === 'returned'
      orderCountMap.set(attr.creator_id, (orderCountMap.get(attr.creator_id) || 0) + 1)
      if (!isCancelledOrRefunded) {
        const net = Math.max(0, Number(order.subtotal || 0) - Number(order.discount_amount || 0))
        revenueMap.set(attr.creator_id, (revenueMap.get(attr.creator_id) || 0) + net)
      }
    }
  }

  return {
    success: true,
    creators: (creators || []).map((c) => ({
      ...c,
      assignedProductsCount: assignmentCountMap.get(c.id) || 0,
      referralLinksCount: linkCountMap.get(c.id) || 0,
      attributedOrdersCount: orderCountMap.get(c.id) || 0,
      generatedRevenue: Math.round((revenueMap.get(c.id) || 0) * 100) / 100,
    })),
    totalCount: count || 0,
    page,
    limit,
  }
}

export async function fetchCreatorDetail(supabase: SupabaseClient, id: string) {
  const { data: creator, error } = await supabase.from('creators').select('*').eq('id', id).single()
  if (error || !creator) return null

  const [
    { data: assignments },
    { data: links },
    { count: totalClicks },
    { data: attributions },
    { data: commissions },
  ] = await Promise.all([
    supabase.from('creator_product_assignments').select('id, quantity, status').eq('creator_id', id),
    supabase
      .from('creator_referral_links')
      .select('id, is_active, creator_product_assignments!inner(creator_id)')
      .eq('creator_product_assignments.creator_id', id),
    supabase.from('creator_referral_clicks').select('id', { count: 'exact', head: true }).eq('creator_id', id),
    supabase
      .from('creator_order_attributions')
      .select('id, orders(subtotal, discount_amount, fulfillment_status, refund_status, return_status)')
      .eq('creator_id', id),
    supabase.from('creator_commissions').select('commission_amount, status').eq('creator_id', id),
  ])

  let generatedRevenue = 0
  for (const attr of (attributions || []) as any[]) {
    const order = attr.orders
    if (!order) continue
    const isCancelledOrRefunded =
      (order.fulfillment_status || '').toLowerCase() === 'cancelled' ||
      (order.refund_status || '').toLowerCase() === 'refunded' ||
      (order.return_status || '').toLowerCase() === 'returned'
    if (!isCancelledOrRefunded) {
      generatedRevenue += Math.max(0, Number(order.subtotal || 0) - Number(order.discount_amount || 0))
    }
  }

  let pendingCommission = 0
  let approvedCommission = 0
  let paidCommission = 0
  for (const comm of commissions || []) {
    const amt = Number(comm.commission_amount || 0)
    if (comm.status === 'pending' || comm.status === 'on_hold') pendingCommission += amt
    if (comm.status === 'approved') approvedCommission += amt
    if (comm.status === 'paid') paidCommission += amt
  }

  return {
    success: true,
    creator,
    stats: {
      totalAssignedProducts:
        assignments?.filter((a) => a.status !== 'cancelled').reduce((s, a) => s + Number(a.quantity || 1), 0) || 0,
      totalReferralLinks: links?.length || 0,
      activeReferralLinks: links?.filter((l: any) => l.is_active).length || 0,
      totalClicks: totalClicks || 0,
      attributedOrders: attributions?.length || 0,
      generatedRevenue: Math.round(generatedRevenue * 100) / 100,
      pendingCommission: Math.round(pendingCommission * 100) / 100,
      approvedCommission: Math.round(approvedCommission * 100) / 100,
      paidCommission: Math.round(paidCommission * 100) / 100,
    },
  }
}

export async function fetchCreatorAssignments(
  supabase: SupabaseClient,
  params: { creatorId?: string | null; status?: string; search?: string } = {}
) {
  let query = supabase
    .from('creator_product_assignments')
    .select(
      `
      *,
      creators ( id, full_name, email ),
      product ( id, name, slug, isActive ),
      product_variants ( id, sku, colors, sizes, stock, image_url, products_id, is_active )
    `
    )
    .order('assigned_at', { ascending: false })

  if (params.creatorId) query = query.eq('creator_id', params.creatorId)
  if (params.status && params.status !== 'all') query = query.eq('status', params.status)

  const { data, error } = await query
  if (error) throw new Error(error.message)

  let assignments = data || []
  const search = (params.search || '').trim().toLowerCase()
  if (search) {
    assignments = assignments.filter((a: any) => {
      const creatorName = (a.creators?.full_name || '').toLowerCase()
      const productName = (a.product?.name || '').toLowerCase()
      const sku = (a.product_variants?.sku || '').toLowerCase()
      return creatorName.includes(search) || productName.includes(search) || sku.includes(search)
    })
  }

  return { success: true, assignments }
}

export async function fetchCreatorReferralLinks(
  supabase: SupabaseClient,
  params: { creatorId?: string | null; status?: string; search?: string } = {}
) {
  let query = supabase
    .from('creator_referral_links')
    .select(
      `
      *,
      creator_product_assignments (
        id,
        creator_id,
        product_id,
        variant_id,
        quantity,
        status,
        creators ( id, full_name, email, status ),
        product ( id, name, slug ),
        product_variants ( id, sku )
      )
    `
    )
    .order('created_at', { ascending: false })

  if (params.status === 'active') query = query.eq('is_active', true)
  else if (params.status === 'inactive') query = query.eq('is_active', false)

  const { data, error } = await query
  if (error) throw new Error(error.message)

  let links = data || []
  if (params.creatorId) {
    links = links.filter((l: any) => l.creator_product_assignments?.creator_id === params.creatorId)
  }

  const search = (params.search || '').trim().toLowerCase()
  if (search) {
    links = links.filter((l: any) => {
      const code = (l.referral_code || '').toLowerCase()
      const creatorName = (l.creator_product_assignments?.creators?.full_name || '').toLowerCase()
      const productName = (l.creator_product_assignments?.product?.name || '').toLowerCase()
      return code.includes(search) || creatorName.includes(search) || productName.includes(search)
    })
  }

  const linkIds = links.map((l: any) => l.id)
  const couponIds = Array.from(
    new Set(links.map((l: any) => l.audience_coupon_id).filter(Boolean))
  ) as string[]
  const clickCountMap = new Map<string, number>()
  const orderCountMap = new Map<string, number>()
  const couponMap = new Map<string, any>()

  if (linkIds.length > 0) {
    const [{ data: clicks }, { data: attrs }, { data: coupons }] = await Promise.all([
      supabase.from('creator_referral_clicks').select('referral_link_id').in('referral_link_id', linkIds),
      supabase.from('creator_order_attributions').select('referral_link_id').in('referral_link_id', linkIds),
      couponIds.length > 0
        ? supabase
            .from('coupons')
            .select(
              'coupon_id, code, title, description, coupon_type, discount_type, discount_value, minimum_order_amount, maximum_discount_amount, usage_limit, per_user_limit, starts_at, expires_at, is_active'
            )
            .in('coupon_id', couponIds)
        : Promise.resolve({ data: [] as any[] }),
    ])

    for (const c of clicks || []) {
      clickCountMap.set(c.referral_link_id, (clickCountMap.get(c.referral_link_id) || 0) + 1)
    }
    for (const a of attrs || []) {
      orderCountMap.set(a.referral_link_id, (orderCountMap.get(a.referral_link_id) || 0) + 1)
    }
    for (const cp of coupons || []) {
      couponMap.set(cp.coupon_id, {
        ...cp,
        status: getCouponLifecycleStatus(cp),
        discount_label: formatCouponDiscountLabel(cp),
      })
    }
  }

  return {
    success: true,
    links: links.map((l: any) => ({
      ...l,
      creators: l.creator_product_assignments?.creators || null,
      audience_coupon: l.audience_coupon_id ? couponMap.get(l.audience_coupon_id) || null : null,
      clicksCount: clickCountMap.get(l.id) || 0,
      ordersCount: orderCountMap.get(l.id) || 0,
    })),
  }
}

export async function fetchCreatorAttributedOrders(
  supabase: SupabaseClient,
  params: {
    creatorId?: string | null
    referralLinkId?: string | null
    paymentStatus?: string
    fulfillmentStatus?: string
    returnStatus?: string
    from?: string | null
    to?: string | null
    page?: number
    limit?: number
  } = {}
) {
  const page = Math.max(1, params.page || 1)
  const limit = Math.min(100, Math.max(1, params.limit || 20))

  let query = supabase
    .from('creator_order_attributions')
    .select(
      `
      id,
      creator_id,
      referral_link_id,
      order_id,
      attributed_at,
      creators ( id, full_name, email ),
      creator_referral_links ( id, referral_code, commission_type, commission_value ),
      orders!inner (
        id,
        created_at,
        grand_total,
        subtotal,
        discount_amount,
        payment_method,
        payment_status,
        fulfillment_status,
        return_status,
        refund_status
      )
    `
    )
    .order('attributed_at', { ascending: false })

  if (params.creatorId) query = query.eq('creator_id', params.creatorId)
  if (params.referralLinkId && params.referralLinkId !== 'all') {
    query = query.eq('referral_link_id', params.referralLinkId)
  }
  if (params.from) query = query.gte('attributed_at', new Date(params.from).toISOString())
  if (params.to) {
    const end = new Date(params.to)
    end.setHours(23, 59, 59, 999)
    query = query.lte('attributed_at', end.toISOString())
  }

  const { data, error } = await query
  if (error) throw new Error(error.message)

  let rows = (data || []) as any[]
  if (params.paymentStatus && params.paymentStatus !== 'all') {
    rows = rows.filter((r) => (r.orders?.payment_status || '').toLowerCase() === params.paymentStatus!.toLowerCase())
  }
  if (params.fulfillmentStatus && params.fulfillmentStatus !== 'all') {
    rows = rows.filter(
      (r) => (r.orders?.fulfillment_status || '').toLowerCase() === params.fulfillmentStatus!.toLowerCase()
    )
  }
  if (params.returnStatus && params.returnStatus !== 'all') {
    rows = rows.filter((r) => (r.orders?.return_status || 'none').toLowerCase() === params.returnStatus!.toLowerCase())
  }

  const totalCount = rows.length
  const start = (page - 1) * limit
  const paginated = rows.slice(start, start + limit)

  const orderIds = paginated.map((r) => r.order_id)
  const commMap = new Map<string, any>()
  if (orderIds.length > 0) {
    const { data: comms } = await supabase
      .from('creator_commissions')
      .select('id, order_id, commission_amount, status')
      .in('order_id', orderIds)
    for (const c of comms || []) commMap.set(c.order_id, c)
  }

  return {
    success: true,
    orders: paginated.map((r) => ({ ...r, commission: commMap.get(r.order_id) || null })),
    totalCount,
    page,
    limit,
  }
}

export async function fetchCreatorCommissions(
  supabase: SupabaseClient,
  params: { creatorId?: string | null; status?: string; search?: string; page?: number; limit?: number } = {}
) {
  const page = Math.max(1, params.page || 1)
  const limit = Math.min(100, Math.max(1, params.limit || 20))

  let query = supabase
    .from('creator_commissions')
    .select(
      `
      *,
      creators ( id, full_name, email ),
      orders (
        id,
        created_at,
        updated_at,
        payment_method,
        order_mode,
        payment_status,
        fulfillment_status,
        return_status,
        refund_status,
        grand_total
      )
    `
    )
    .order('created_at', { ascending: false })

  if (params.creatorId) query = query.eq('creator_id', params.creatorId)
  if (params.status && params.status !== 'all') query = query.eq('status', params.status)

  const { data, error } = await query
  if (error) throw new Error(error.message)

  let rows = (data || []) as any[]

  // Attach referral link codes manually (no FK constraint on creator_commissions.referral_link_id)
  const linkIds = Array.from(new Set(rows.map((r) => r.referral_link_id).filter(Boolean)))
  const linkMap = new Map<string, { id: string; referral_code: string }>()
  if (linkIds.length > 0) {
    const { data: links } = await supabase
      .from('creator_referral_links')
      .select('id, referral_code')
      .in('id', linkIds)
    for (const l of links || []) {
      linkMap.set(l.id, l)
    }
  }
  rows = rows.map((r) => ({
    ...r,
    creator_referral_links: linkMap.get(r.referral_link_id) || null,
  }))
  const search = (params.search || '').trim().toLowerCase()
  if (search) {
    rows = rows.filter((r) => {
      const cName = (r.creators?.full_name || '').toLowerCase()
      const oId = (r.order_id || '').toLowerCase()
      const code = (r.creator_referral_links?.referral_code || '').toLowerCase()
      return cName.includes(search) || oId.includes(search) || code.includes(search)
    })
  }

  const totalCount = rows.length
  const start = (page - 1) * limit
  const pageRows = rows.slice(start, start + limit)
  const deliveredAt = await fetchForwardDeliveredAt(
    supabase,
    pageRows.map((r) => r.orders?.id).filter(Boolean)
  )
  const paginated = pageRows.map((r) => ({
    ...r,
    eligibility: r.orders
      ? evaluateCommissionEligibility(r.orders, { deliveredAt: deliveredAt.get(r.orders.id) || null })
      : { eligible: false, reason: 'Order missing', eligibleAt: null },
  }))

  return {
    success: true,
    commissions: paginated,
    totalCount,
    page,
    limit,
  }
}

export async function fetchReferralLinkDetail(supabase: SupabaseClient, id: string) {
  const { data: link, error } = await supabase
    .from('creator_referral_links')
    .select(
      `
      *,
      creator_product_assignments (
        id,
        creator_id,
        product_id,
        variant_id,
        status,
        creators ( id, full_name, email, status ),
        product ( id, name, slug ),
        product_variants ( id, sku )
      )
    `
    )
    .eq('id', id)
    .single()

  if (error || !link) return null

  const [
    { data: clicks, count: totalClicksCount },
    { data: attributions },
    { data: commissions },
    { data: audienceCouponRow },
  ] = await Promise.all([
    supabase
      .from('creator_referral_clicks')
      .select('id, visitor_token_hash, clicked_at, expires_at, landing_url, user_id', {
        count: 'exact',
      })
      .eq('referral_link_id', id)
      .order('clicked_at', { ascending: false })
      .limit(200),
    supabase
      .from('creator_order_attributions')
      .select(
        `
        id,
        order_id,
        attributed_at,
        orders (
          id,
          created_at,
          grand_total,
          subtotal,
          discount_amount,
          payment_method,
          payment_status,
          fulfillment_status,
          return_status,
          refund_status
        )
      `
      )
      .eq('referral_link_id', id)
      .order('attributed_at', { ascending: false })
      .limit(100),
    supabase
      .from('creator_commissions')
      .select('*')
      .eq('referral_link_id', id)
      .order('created_at', { ascending: false })
      .limit(100),
    link.audience_coupon_id
      ? supabase
          .from('coupons')
          .select(
            'coupon_id, code, title, description, coupon_type, discount_type, discount_value, minimum_order_amount, maximum_discount_amount, usage_limit, per_user_limit, starts_at, expires_at, is_active'
          )
          .eq('coupon_id', link.audience_coupon_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ])

  const audienceCoupon = audienceCouponRow
    ? {
        ...audienceCouponRow,
        status: getCouponLifecycleStatus(audienceCouponRow),
        discount_label: formatCouponDiscountLabel(audienceCouponRow),
      }
    : null

  const clickRows = clicks || []
  const uniqueVisitors = new Set(clickRows.map((c) => c.visitor_token_hash)).size
  const loggedInVisits = clickRows.filter((c) => Boolean(c.user_id)).length
  const totalClicks = totalClicksCount ?? clickRows.length
  const attributionRows = (attributions || []) as any[]

  let generatedRevenue = 0
  for (const attr of attributionRows) {
    const order = attr.orders
    if (!order) continue
    const isExcluded =
      (order.fulfillment_status || '').toLowerCase() === 'cancelled' ||
      (order.refund_status || '').toLowerCase() === 'refunded' ||
      (order.return_status || '').toLowerCase() === 'returned'
    if (!isExcluded) {
      generatedRevenue += Math.max(
        0,
        Number(order.subtotal || 0) - Number(order.discount_amount || 0)
      )
    }
  }

  let pendingCommission = 0
  let approvedCommission = 0
  let paidCommission = 0
  for (const c of commissions || []) {
    const amt = Number(c.commission_amount || 0)
    if (c.status === 'pending' || c.status === 'on_hold') pendingCommission += amt
    else if (c.status === 'approved') approvedCommission += amt
    else if (c.status === 'paid') paidCommission += amt
  }

  const conversionRate =
    totalClicks > 0 ? Math.round((attributionRows.length / totalClicks) * 10000) / 100 : 0

  return {
    success: true,
    link: {
      ...link,
      audience_coupon: audienceCoupon,
    },
    stats: {
      totalClicks,
      uniqueVisitors,
      loggedInVisits,
      guestVisits: Math.max(0, clickRows.length - loggedInVisits),
      attributedOrders: attributionRows.length,
      conversionRate,
      generatedRevenue: Math.round(generatedRevenue * 100) / 100,
      pendingCommission: Math.round(pendingCommission * 100) / 100,
      approvedCommission: Math.round(approvedCommission * 100) / 100,
      paidCommission: Math.round(paidCommission * 100) / 100,
    },
    clicks: clickRows,
    attributions: attributionRows,
    commissions: commissions || [],
  }
}

