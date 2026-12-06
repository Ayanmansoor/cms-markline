import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth/require-admin'
import { createReferralLinkSchema } from '@/lib/validations/creator'
import { fetchCreatorReferralLinks } from '@/lib/queries/creators'
import { buildEncryptedReferralUrl } from '@/lib/creator/referral-token'
import { validateAssignableAudienceCoupon } from '@/lib/creator/coupon'

function generateAutoCode(fullName: string): string {
  const prefix =
    fullName
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 6) || 'MKL'
  const suffix = Math.random().toString(36).substring(2, 6).toUpperCase()
  return `${prefix}${suffix}`
}

export async function GET(request: Request) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const { searchParams } = new URL(request.url)
    const data = await fetchCreatorReferralLinks(auth.supabase, {
      creatorId: searchParams.get('creatorId'),
      status: searchParams.get('status') || 'all',
      search: searchParams.get('search') || '',
    })
    return NextResponse.json(data)
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal Server Error' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const auth = await requireAdmin()
  if (!auth.authorized) return auth.response

  try {
    const body = await request.json()
    const parsed = createReferralLinkSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Validation failed' },
        { status: 400 }
      )
    }

    const payload = parsed.data
    const { supabase } = auth

    // Verify assignment exists & fetch creator + product info
    const { data: assignment } = await supabase
      .from('creator_product_assignments')
      .select('id, creator_id, product_id, creators(id, full_name), product(id, slug)')
      .eq('id', payload.assignment_id)
      .single()

    if (!assignment) {
      return NextResponse.json({ error: 'Product assignment not found' }, { status: 404 })
    }

    // Enforce unique_referral_link_per_assignment
    const { data: existingForAssignment } = await supabase
      .from('creator_referral_links')
      .select('id')
      .eq('assignment_id', payload.assignment_id)
      .maybeSingle()

    if (existingForAssignment) {
      return NextResponse.json(
        { error: 'This product assignment already has a referral link' },
        { status: 400 }
      )
    }

    const creatorName = (assignment as any).creators?.full_name || 'MKL'
    let finalCode = payload.referral_code?.trim().toUpperCase() || ''
    if (!finalCode) {
      finalCode = generateAutoCode(creatorName)
    }

    const { data: duplicate } = await supabase
      .from('creator_referral_links')
      .select('id')
      .eq('referral_code', finalCode)
      .maybeSingle()

    if (duplicate) {
      return NextResponse.json(
        { error: `Referral code "${finalCode}" is already in use` },
        { status: 400 }
      )
    }

    let audienceCouponId: string | null = null
    if (payload.audience_coupon_id) {
      const check = await validateAssignableAudienceCoupon(supabase, payload.audience_coupon_id)
      if (!check.valid) {
        return NextResponse.json({ error: check.error }, { status: 400 })
      }
      audienceCouponId = check.coupon.coupon_id
    }

    const productSlug = (assignment as any).product?.slug
    const destUrl = buildEncryptedReferralUrl(productSlug, {
      rc: finalCode,
      ass: payload.assignment_id,
      pi: String(assignment.product_id),
      ci: String(assignment.creator_id),
    })

    const { data: link, error } = await supabase
      .from('creator_referral_links')
      .insert({
        assignment_id: payload.assignment_id,
        referral_code: finalCode,
        destination_url: destUrl,
        commission_type: payload.commission_type,
        commission_value: payload.commission_value,
        attribution_days: payload.attribution_days || 30,
        is_active: payload.is_active ?? true,
        audience_coupon_id: audienceCouponId,
      })
      .select(
        `
        *,
        creator_product_assignments (
          id,
          creator_id,
          creators ( id, full_name, email ),
          product ( id, name ),
          product_variants ( id, sku )
        )
      `
      )
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    return NextResponse.json({ success: true, link }, { status: 201 })
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Internal Server Error' }, { status: 500 })
  }
}
