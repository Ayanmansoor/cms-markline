import type { SupabaseClient } from '@supabase/supabase-js'

export type CouponLifecycleStatus = 'active' | 'inactive' | 'expired' | 'upcoming'

export interface AudienceCouponSummary {
  coupon_id: string
  code: string
  title: string | null
  description: string | null
  coupon_type: string | null
  discount_type: string | null
  discount_value: number | null
  minimum_order_amount: number | null
  maximum_discount_amount: number | null
  usage_limit: number | null
  per_user_limit: number | null
  starts_at: string | null
  expires_at: string | null
  is_active: boolean | null
}

export function getCouponLifecycleStatus(
  coupon: Pick<AudienceCouponSummary, 'is_active' | 'starts_at' | 'expires_at'>,
  now: Date = new Date()
): CouponLifecycleStatus {
  if (!coupon.is_active) return 'inactive'
  if (coupon.starts_at && now < new Date(coupon.starts_at)) return 'upcoming'
  if (coupon.expires_at && now > new Date(coupon.expires_at)) return 'expired'
  return 'active'
}

export function formatCouponDiscountLabel(
  coupon: Pick<AudienceCouponSummary, 'discount_type' | 'discount_value'>
): string {
  const type = String(coupon.discount_type || '').toLowerCase()
  const val = Number(coupon.discount_value || 0)
  if (type === 'free shipping') return 'Free Shipping'
  if (type === 'percentage' || type === 'percent') return `${val}% OFF`
  return `₹${val} OFF`
}

export async function getCouponUsageCount(
  supabase: SupabaseClient,
  couponCode: string
): Promise<number> {
  const { count } = await supabase
    .from('orders')
    .select('id', { count: 'exact', head: true })
    .eq('coupon_code', couponCode)
    .neq('fulfillment_status', 'Cancelled')

  return count || 0
}

export async function validateAssignableAudienceCoupon(
  supabase: SupabaseClient,
  couponId: string
): Promise<{ valid: true; coupon: AudienceCouponSummary } | { valid: false; error: string }> {
  const { data: coupon, error } = await supabase
    .from('coupons')
    .select(
      'coupon_id, code, title, description, coupon_type, discount_type, discount_value, minimum_order_amount, maximum_discount_amount, usage_limit, per_user_limit, starts_at, expires_at, is_active'
    )
    .eq('coupon_id', couponId)
    .maybeSingle()

  if (error || !coupon) {
    return { valid: false, error: 'Selected audience coupon was not found' }
  }

  if (String(coupon.coupon_type || 'PUBLIC').toUpperCase() !== 'CREATOR') {
    return { valid: false, error: 'Only creator-type coupons can be assigned to referral links' }
  }

  const status = getCouponLifecycleStatus(coupon)
  if (status === 'inactive') {
    return { valid: false, error: 'Selected audience coupon is inactive' }
  }
  if (status === 'upcoming') {
    return { valid: false, error: 'Selected audience coupon is not active yet' }
  }
  if (status === 'expired') {
    return { valid: false, error: 'Selected audience coupon has expired' }
  }

  if (coupon.usage_limit && Number(coupon.usage_limit) > 0) {
    const used = await getCouponUsageCount(supabase, coupon.code)
    if (used >= Number(coupon.usage_limit)) {
      return { valid: false, error: 'Selected audience coupon has reached its usage limit' }
    }
  }

  return { valid: true, coupon: coupon as AudienceCouponSummary }
}

