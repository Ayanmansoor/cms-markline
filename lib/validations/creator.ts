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


// ---------------------------------------------------------------------------
// Creator payout details (table public.creator_payout_details).
// These patterns mirror the table's check constraints exactly; keep them in sync.
// ---------------------------------------------------------------------------

export const payoutMethodEnum = z.enum(['bank', 'upi'])
export type PayoutMethod = z.infer<typeof payoutMethodEnum>

export const PAYOUT_PATTERNS = {
  accountHolderName: /^[A-Za-z][A-Za-z .'-]{1,99}$/,
  accountNumber: /^[0-9]{9,18}$/,
  ifscCode: /^[A-Z]{4}0[A-Z0-9]{6}$/,
  upiId: /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z]{2,64}$/,
  panNumber: /^[A-Z]{5}[0-9]{4}[A-Z]$/,
} as const

const stripWhitespace = (value: string) => value.replace(/\s+/g, '')

interface PayoutSchemaOptions {
  /** Bank method without a saved account number: the number must be entered. */
  requireAccountNumber?: boolean
  /** The form asks for the account number twice; the API only checks it when sent. */
  requireConfirmation?: boolean
}

/**
 * Normalises (trim; IFSC/PAN upper case; UPI lower case; spaces removed from account numbers)
 * and validates payout details. Only the fields of the chosen method are checked; the others
 * are ignored here and cleared by `toPayoutDetailsRow`. An empty account number is allowed by
 * default because the API keeps the saved one (see app/api/creators/[id]/payout-details).
 */
export function buildPayoutDetailsSchema(options: PayoutSchemaOptions = {}) {
  return z
    .object({
      payout_method: payoutMethodEnum,
      account_holder_name: z.string().trim().optional().nullable(),
      bank_name: z.string().trim().optional().nullable(),
      account_number: z.string().overwrite(stripWhitespace).optional().nullable(),
      confirm_account_number: z.string().overwrite(stripWhitespace).optional().nullable(),
      ifsc_code: z.string().trim().toUpperCase().optional().nullable(),
      upi_id: z.string().trim().toLowerCase().optional().nullable(),
      pan_number: z.string().trim().toUpperCase().optional().nullable(),
      /** Removes a saved PAN. An empty `pan_number` keeps the saved one. */
      clear_pan: z.boolean().optional(),
    })
    .superRefine((v, ctx) => {
      const fail = (path: string, message: string) =>
        ctx.addIssue({ code: 'custom', path: [path], message })

      if (v.payout_method === 'bank') {
        if (!v.account_holder_name) {
          fail('account_holder_name', 'Account holder name is required')
        } else if (!PAYOUT_PATTERNS.accountHolderName.test(v.account_holder_name)) {
          fail(
            'account_holder_name',
            'Account holder name must start with a letter and use only letters, spaces, dots, apostrophes or hyphens (2-100 characters)'
          )
        }

        if (!v.bank_name) {
          fail('bank_name', 'Bank name is required')
        } else if (v.bank_name.length < 2 || v.bank_name.length > 100) {
          fail('bank_name', 'Bank name must be 2-100 characters')
        }

        if (v.account_number) {
          if (!PAYOUT_PATTERNS.accountNumber.test(v.account_number)) {
            fail('account_number', 'Account number must be 9-18 digits')
          }
        } else if (options.requireAccountNumber) {
          fail('account_number', 'Account number is required')
        }

        if (v.confirm_account_number) {
          if (v.confirm_account_number !== v.account_number) {
            fail('confirm_account_number', 'Account numbers do not match')
          }
        } else if (options.requireConfirmation && v.account_number) {
          fail('confirm_account_number', 'Re-enter the account number to confirm it')
        }

        if (!v.ifsc_code) {
          fail('ifsc_code', 'IFSC code is required')
        } else if (!PAYOUT_PATTERNS.ifscCode.test(v.ifsc_code)) {
          fail('ifsc_code', 'IFSC must be 11 characters: 4 letters, 0, then 6 letters or digits (e.g. HDFC0001234)')
        }
      } else if (!v.upi_id) {
        fail('upi_id', 'UPI ID is required')
      } else if (!PAYOUT_PATTERNS.upiId.test(v.upi_id)) {
        fail('upi_id', 'UPI ID must look like name@bank (letters, digits, dot, underscore or hyphen before @)')
      }

      if (v.pan_number && !PAYOUT_PATTERNS.panNumber.test(v.pan_number)) {
        fail('pan_number', 'PAN must be 10 characters: 5 letters, 4 digits, 1 letter (e.g. ABCDE1234F)')
      }
    })
}

/** API schema: account number optional (the saved one is kept), confirmation checked only when sent. */
export const payoutDetailsSchema = buildPayoutDetailsSchema()
export type PayoutDetailsInput = z.infer<typeof payoutDetailsSchema>

export interface PayoutDetailsRow {
  payout_method: PayoutMethod
  account_holder_name: string | null
  bank_name: string | null
  account_number: string | null
  ifsc_code: string | null
  upi_id: string | null
  pan_number: string | null
}

/** Builds the stored row: fields of the other method are cleared, empty strings become null. */
export function toPayoutDetailsRow(v: {
  payout_method: PayoutMethod
  account_holder_name?: string | null
  bank_name?: string | null
  account_number?: string | null
  ifsc_code?: string | null
  upi_id?: string | null
  pan_number?: string | null
}): PayoutDetailsRow {
  const bank = v.payout_method === 'bank'
  return {
    payout_method: v.payout_method,
    account_holder_name: bank ? v.account_holder_name || null : null,
    bank_name: bank ? v.bank_name || null : null,
    account_number: bank ? v.account_number || null : null,
    ifsc_code: bank ? v.ifsc_code || null : null,
    upi_id: bank ? null : v.upi_id || null,
    pan_number: v.pan_number || null,
  }
}
