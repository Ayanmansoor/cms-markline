import crypto from 'crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  calculateCommissionAmount,
  computeOrderCommissionBase,
  type CommissionType,
} from './commission'

export const REFERRAL_COOKIE_NAME = 'mkl_ref_visitor'

export function generateVisitorToken(): string {
  return crypto.randomBytes(32).toString('hex')
}

export function hashVisitorToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex')
}

export interface ValidClickResolution {
  clickId: string
  creatorId: string
  referralLinkId: string
  commissionType: CommissionType
  commissionValue: number
  attributionDays: number
  creatorUserId: string | null
}

/**
 * Resolves the latest valid click within its attribution window for a visitor token.
 * Enforces 30-day (or link-configured attribution_days) last-click attribution.
 */
export async function resolveLatestValidClick(
  supabase: SupabaseClient,
  rawVisitorToken: string
): Promise<ValidClickResolution | null> {
  if (!rawVisitorToken) return null

  const tokenHash = hashVisitorToken(rawVisitorToken)
  const nowIso = new Date().toISOString()

  const { data: clicks, error } = await supabase
    .from('creator_referral_clicks')
    .select(
      `
      id,
      creator_id,
      referral_link_id,
      clicked_at,
      expires_at,
      creator_referral_links!inner (
        id,
        assignment_id,
        commission_type,
        commission_value,
        attribution_days,
        is_active,
        creator_product_assignments!inner (
          id,
          creator_id
        )
      ),
      creators!inner (
        id,
        user_id,
        status
      )
    `
    )
    .eq('visitor_token_hash', tokenHash)
    .gt('expires_at', nowIso)
    .order('clicked_at', { ascending: false })
    .limit(10)

  if (error || !clicks || clicks.length === 0) {
    return null
  }

  for (const click of clicks as any[]) {
    const link = click.creator_referral_links
    const creator = click.creators
    const linkCreatorId = link?.creator_product_assignments?.creator_id
    if (!link || !creator) continue
    if (link.is_active !== true) continue
    if (creator.status !== 'approved') continue
    if (linkCreatorId !== click.creator_id) continue

    return {
      clickId: click.id,
      creatorId: click.creator_id,
      referralLinkId: click.referral_link_id,
      commissionType: (link.commission_type === 'fixed' ? 'fixed' : 'percentage') as CommissionType,
      commissionValue: Number(link.commission_value || 0),
      attributionDays: Number(link.attribution_days || 30),
      creatorUserId: creator.user_id || null,
    }
  }

  return null
}

/**
 * Attributes an order to the creator from the latest valid referral click
 * and snapshots a pending commission record. Safe against duplicates (UNIQUE(order_id))
 * and rejects self-referrals.
 */
export async function attributeOrderToCreator(
  supabase: SupabaseClient,
  orderId: string,
  rawVisitorToken: string | undefined | null
): Promise<{ attributed: boolean; reason: string; attributionId?: string; commissionId?: string }> {
  try {
    if (!rawVisitorToken) {
      return { attributed: false, reason: 'No referral visitor token present' }
    }

    // 1. Check existing attribution (idempotency & 1 creator per order)
    const { data: existingAttr } = await supabase
      .from('creator_order_attributions')
      .select('id')
      .eq('order_id', orderId)
      .maybeSingle()

    if (existingAttr) {
      return { attributed: false, reason: 'Order already attributed' }
    }

    // 2. Resolve latest valid click
    const resolved = await resolveLatestValidClick(supabase, rawVisitorToken)
    if (!resolved) {
      return { attributed: false, reason: 'No active, non-expired referral click found' }
    }

    // 3. Fetch order & items
    const { data: order, error: orderErr } = await supabase
      .from('orders')
      .select('*, order_items(*)')
      .eq('id', orderId)
      .single()

    if (orderErr || !order) {
      return { attributed: false, reason: 'Order not found' }
    }

    // 4. Reject self-referrals where detectable
    if (resolved.creatorUserId && order.user_id && resolved.creatorUserId === order.user_id) {
      return { attributed: false, reason: 'Self-referral rejected' }
    }

    // 5. Insert attribution (enforces UNIQUE(order_id))
    const { data: attribution, error: attrErr } = await supabase
      .from('creator_order_attributions')
      .insert({
        creator_id: resolved.creatorId,
        referral_link_id: resolved.referralLinkId,
        order_id: orderId,
        attributed_at: new Date().toISOString(),
      })
      .select('id')
      .single()

    if (attrErr) {
      return { attributed: false, reason: attrErr.message }
    }

    // 6. Snapshot commission calculation
    const commissionBase = computeOrderCommissionBase(order, order.order_items || [])
    const commissionAmount = calculateCommissionAmount(
      resolved.commissionType,
      resolved.commissionValue,
      commissionBase
    )

    const { data: commission, error: commErr } = await supabase
      .from('creator_commissions')
      .insert({
        creator_id: resolved.creatorId,
        order_id: orderId,
        referral_link_id: resolved.referralLinkId,
        commission_type: resolved.commissionType,
        commission_rate: resolved.commissionValue,
        commission_base: commissionBase,
        commission_amount: commissionAmount,
        status: 'pending',
        notes: `Snapshotted at attribution (${resolved.commissionType}: ${resolved.commissionValue})`,
      })
      .select('id')
      .single()

    if (commErr) {
      return {
        attributed: true,
        reason: `Attributed, but commission creation failed: ${commErr.message}`,
        attributionId: attribution.id,
      }
    }

    return {
      attributed: true,
      reason: 'Order attributed and commission snapshotted',
      attributionId: attribution.id,
      commissionId: commission.id,
    }
  } catch (err: any) {
    // Never fail normal checkout if referral attribution encounters an unexpected error
    return { attributed: false, reason: err?.message || 'Attribution error' }
  }
}

