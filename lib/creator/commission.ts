import { isCodOrder } from '@/lib/orderRules'

export type CommissionType = 'percentage' | 'fixed'
export type CommissionStatus =
  | 'pending'
  | 'on_hold'
  | 'approved'
  | 'paid'
  | 'rejected'
  | 'reversed'

export interface OrderForCommission {
  id: string
  subtotal: number | string | null
  discount_amount: number | string | null
  shipping_charge: number | string | null
  tax_amount: number | string | null
  grand_total: number | string | null
  payment_method: string | null
  order_mode?: string | null
  payment_status: string | null
  fulfillment_status: string | null
  return_status: string | null
  refund_status: string | null
  updated_at?: string | null
  created_at?: string | null
}

export interface OrderItemForCommission {
  final_price: number | string | null
  unit_price?: number | string | null
  quantity?: number | null
  discount_amount?: number | string | null
}

/**
 * Computes eligible product revenue (excludes shipping charges & taxes,
 * accounts for item/order discounts).
 */
export function computeOrderCommissionBase(
  order: OrderForCommission,
  items: OrderItemForCommission[] = []
): number {
  if (items && items.length > 0) {
    const itemsSum = items.reduce((acc, item) => {
      if (item.final_price !== null && item.final_price !== undefined) {
        return acc + Number(item.final_price || 0)
      }
      const lineTotal =
        Number(item.unit_price || 0) * Number(item.quantity || 1) -
        Number(item.discount_amount || 0)
      return acc + Math.max(0, lineTotal)
    }, 0)
    return Math.round(Math.max(0, itemsSum) * 100) / 100
  }

  const subtotal = Number(order.subtotal || 0)
  const discount = Number(order.discount_amount || 0)
  return Math.round(Math.max(0, subtotal - discount) * 100) / 100
}

/**
 * Calculates creator commission server-side from snapshotted link rules.
 */
export function calculateCommissionAmount(
  commissionType: CommissionType,
  commissionRate: number,
  commissionBase: number
): number {
  if (commissionBase <= 0 || commissionRate <= 0) return 0
  if (commissionType === 'percentage') {
    const clampedRate = Math.min(100, Math.max(0, commissionRate))
    return Math.round(((commissionBase * clampedRate) / 100) * 100) / 100
  }
  // Fixed amount per eligible order
  return Math.round(Math.max(0, commissionRate) * 100) / 100
}

export interface EligibilityResult {
  eligible: boolean
  reason: string
  eligibleAt: string | null
}

/**
 * Evaluates whether an attributed order's commission is eligible for approval.
 * - PREPAID: Delivered + 7 days waiting window + no return/refund/cancellation.
 * - COD: Delivered + Shiprocket COD remittance confirmed + 7 days + no return/refund/cancellation.
 *   Remittance counts as confirmed when the order's payment_status is PAID ("Mark COD money
 *   received" on the order page) or when codRemittanceConfirmed is passed.
 * The 7 days run from options.deliveredAt (the forward shipment's delivered_at). Pass it whenever
 * the caller can: the fallback, order.updated_at, moves whenever the order row is edited.
 */
export function evaluateCommissionEligibility(
  order: OrderForCommission,
  options: {
    deliveredAt?: string | null
    codRemittanceConfirmed?: boolean
    now?: Date
  } = {}
): EligibilityResult {
  const now = options.now || new Date()
  const fulfillment = (order.fulfillment_status || '').toLowerCase()
  const returnStatus = (order.return_status || '').toLowerCase()
  const refundStatus = (order.refund_status || '').toLowerCase()
  const isCod = isCodOrder(order)

  if (fulfillment === 'cancelled') {
    return { eligible: false, reason: 'Order is cancelled', eligibleAt: null }
  }
  if (
    refundStatus === 'refunded' ||
    refundStatus === 'partial' ||
    returnStatus === 'returned' ||
    returnStatus === 'return_initiated' ||
    returnStatus === 'requested'
  ) {
    return {
      eligible: false,
      reason: 'Order has an active return or refund',
      eligibleAt: null,
    }
  }
  if (fulfillment !== 'delivered' && fulfillment !== 'completed') {
    return {
      eligible: false,
      reason: `Order is not delivered yet (current: ${order.fulfillment_status || 'Pending'})`,
      eligibleAt: null,
    }
  }

  const refDateStr = options.deliveredAt || order.updated_at || order.created_at
  const refDate = refDateStr ? new Date(refDateStr) : now
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000
  const eligibleDate = new Date(refDate.getTime() + sevenDaysMs)

  if (isCod) {
    const remitted =
      options.codRemittanceConfirmed === true ||
      String(order.payment_status || '').toUpperCase() === 'PAID'
    if (!remitted) {
      return {
        eligible: false,
        reason: 'COD order requires Shiprocket COD remittance confirmation',
        eligibleAt: eligibleDate.toISOString(),
      }
    }
    if (now < eligibleDate) {
      return {
        eligible: false,
        reason: `Return window active until ${eligibleDate.toLocaleDateString()}`,
        eligibleAt: eligibleDate.toISOString(),
      }
    }
    return {
      eligible: true,
      reason: 'COD delivered, remittance confirmed, return window passed',
      eligibleAt: eligibleDate.toISOString(),
    }
  }

  // PREPAID
  if (now < eligibleDate) {
    return {
      eligible: false,
      reason: `Prepaid 7-day post-delivery window ends on ${eligibleDate.toLocaleDateString()}`,
      eligibleAt: eligibleDate.toISOString(),
    }
  }

  return {
    eligible: true,
    reason: 'Prepaid delivered and 7-day return window passed',
    eligibleAt: eligibleDate.toISOString(),
  }
}

export const ALLOWED_COMMISSION_TRANSITIONS: Record<CommissionStatus, CommissionStatus[]> = {
  pending: ['approved', 'on_hold', 'rejected', 'reversed'],
  on_hold: ['approved', 'rejected', 'reversed'],
  approved: ['paid', 'reversed'],
  paid: ['reversed'],
  rejected: [],
  reversed: [],
}

