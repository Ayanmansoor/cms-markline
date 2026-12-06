import { z } from 'zod'

export const creatorStatusEnum = z.enum(['pending', 'approved', 'rejected', 'suspended'])

export const createCreatorSchema = z.object({
  full_name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
  email: z
    .string()
    .trim()
    .email('Invalid email address')
    .optional()
    .or(z.literal(''))
    .nullable(),
  phone: z
    .string()
    .trim()
    .regex(/^[+]?[0-9\s-]{8,15}$/, 'Invalid phone number format')
    .optional()
    .or(z.literal(''))
    .nullable(),
  instagram_url: z
    .string()
    .trim()
    .url('Invalid Instagram URL')
    .optional()
    .or(z.literal(''))
    .nullable(),
  youtube_url: z
    .string()
    .trim()
    .url('Invalid YouTube URL')
    .optional()
    .or(z.literal(''))
    .nullable(),
  profile_image: z
    .string()
    .trim()
    .url('Invalid profile image URL')
    .optional()
    .or(z.literal(''))
    .nullable(),
  status: creatorStatusEnum.default('approved'),
  admin_notes: z.string().trim().max(2000).optional().nullable(),
})

export const updateCreatorSchema = createCreatorSchema.partial()

export const assignmentStatusEnum = z.enum(['assigned', 'sent', 'received', 'cancelled'])

export const createAssignmentSchema = z.object({
  creator_id: z.string().uuid('Invalid creator ID'),
  product_id: z.coerce.number().int().positive('Product is required'),
  variant_id: z.coerce.number().int().positive('Variant is required'),
  quantity: z.coerce.number().int().min(1, 'Quantity must be at least 1').max(1000),
  notes: z.string().trim().max(1000).optional().nullable(),
})

export const updateAssignmentSchema = z.object({
  status: assignmentStatusEnum,
  notes: z.string().trim().max(1000).optional().nullable(),
})

export const commissionTypeEnum = z.enum(['percentage', 'fixed'])

export const STOREFRONT_BASE_URL = (
  process.env.NEXT_PUBLIC_STOREFRONT_URL ||
  process.env.STOREFRONT_URL ||
  'https://shopmarkline.in'
).replace(/\/+$/, '')

export function buildStorefrontProductBaseUrl(productSlug?: string | null): string {
  return productSlug
    ? `${STOREFRONT_BASE_URL}/product/${encodeURIComponent(productSlug)}`
    : STOREFRONT_BASE_URL
}

const ALLOWED_DOMAINS = ['shopmarkline.in', 'www.shopmarkline.in']

function getAllowedHostnames(): string[] {
  try {
    const envHost = new URL(STOREFRONT_BASE_URL).hostname.toLowerCase()
    return envHost && !ALLOWED_DOMAINS.includes(envHost)
      ? [...ALLOWED_DOMAINS, envHost]
      : ALLOWED_DOMAINS
  } catch {
    return ALLOWED_DOMAINS
  }
}

export function isValidMarklineDestinationUrl(urlStr: string): boolean {
  if (!urlStr) return true // Empty defaults to STOREFRONT_BASE_URL
  if (urlStr.startsWith('/')) return true
  try {
    const parsed = new URL(urlStr)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false
    return getAllowedHostnames().includes(parsed.hostname.toLowerCase())
  } catch {
    return false
  }
}

export const createReferralLinkSchema = z
  .object({
    assignment_id: z.string().uuid('Invalid assignment ID'),
    referral_code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9_-]{3,32}$/, 'Code must be 3-32 alphanumeric characters, _ or -')
      .optional()
      .or(z.literal('')),
    destination_url: z
      .string()
      .trim()
      .refine(isValidMarklineDestinationUrl, {
        message: 'Destination URL must belong to shopmarkline.in or be a relative path',
      })
      .optional()
      .nullable(),
    commission_type: commissionTypeEnum.default('percentage'),
    commission_value: z.coerce.number().min(0, 'Commission cannot be negative'),
    attribution_days: z.coerce.number().int().min(1).max(365).default(30),
    is_active: z.boolean().default(true),
    audience_coupon_id: z.string().uuid('Invalid coupon ID').optional().nullable(),
  })
  .refine(
    (data) => !(data.commission_type === 'percentage' && data.commission_value > 100),
    {
      message: 'Percentage commission cannot exceed 100%',
      path: ['commission_value'],
    }
  )

export const updateReferralLinkSchema = z
  .object({
    assignment_id: z.string().uuid('Invalid assignment ID').optional(),
    destination_url: z
      .string()
      .trim()
      .refine(isValidMarklineDestinationUrl, {
        message: 'Destination URL must belong to shopmarkline.in or be a relative path',
      })
      .optional()
      .nullable(),
    commission_type: commissionTypeEnum.optional(),
    commission_value: z.coerce.number().min(0).optional(),
    attribution_days: z.coerce.number().int().min(1).max(365).optional(),
    is_active: z.boolean().optional(),
    audience_coupon_id: z.string().uuid('Invalid coupon ID').optional().nullable(),
  })
  .refine(
    (data) =>
      !(
        data.commission_type === 'percentage' &&
        typeof data.commission_value === 'number' &&
        data.commission_value > 100
      ),
    {
      message: 'Percentage commission cannot exceed 100%',
      path: ['commission_value'],
    }
  )

export const commissionActionSchema = z.object({
  action: z.enum(['approve', 'reject', 'mark_paid', 'reverse', 'hold']),
  notes: z.string().trim().max(1000).optional().nullable(),
  cod_remittance_confirmed: z.boolean().optional(),
})

