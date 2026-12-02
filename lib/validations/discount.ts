import { z } from 'zod'

export const DISCOUNT_CATEGORIES = ['COUPON', 'ONLINE_PAYMENT', 'PROMOTIONAL'] as const
export type DiscountCategory = (typeof DISCOUNT_CATEGORIES)[number]

export const DISCOUNT_CATEGORY_LABELS: Record<DiscountCategory, string> = {
  COUPON: 'Coupon',
  ONLINE_PAYMENT: 'Online Payment',
  PROMOTIONAL: 'Promotional',
}

export function formatProductCardDiscountLabel(
  value: number | string | null | undefined,
  inPercent: boolean
): string {
  const num = Number(value || 0)
  const formatted = Number.isInteger(num) ? String(num) : String(num)
  return inPercent
    ? `${formatted}% OFF on online payment`
    : `₹${formatted} OFF on online payment`
}

export const discountPayloadSchema = z
  .object({
    name: z.string().trim().min(1, 'Discount name is required').max(150),
    discount_type: z.enum(DISCOUNT_CATEGORIES).default('COUPON'),
    inPercent: z.boolean().default(true),
    discount_persent: z.coerce
      .number({ message: 'Discount value must be a valid number' })
      .gt(0, 'Discount value must be greater than zero'),
    discount_start: z.string().trim().optional().nullable(),
    discount_end: z.string().trim().optional().nullable(),
    is_active: z.boolean().default(true),
    show_on_product_card: z.boolean().default(false),
    payment_method: z.string().trim().optional().nullable(),
    code: z.string().trim().optional().nullable(),
    isMinimumRequirement: z.boolean().default(false),
    purchase_amount: z.coerce.number().min(0, 'Minimum purchase cannot be negative').optional().nullable(),
    quantity: z.coerce.number().int().min(0, 'Minimum quantity cannot be negative').optional().nullable(),
    user: z.string().trim().optional().nullable(),
    limit_per_customer: z.boolean().default(false),
  })
  .superRefine((data, ctx) => {
    if (data.inPercent && data.discount_persent > 100) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Percentage discount cannot exceed 100%',
        path: ['discount_persent'],
      })
    }

    if (data.discount_start && data.discount_end) {
      const start = new Date(data.discount_start)
      const end = new Date(data.discount_end)
      if (!isNaN(start.getTime()) && !isNaN(end.getTime()) && start > end) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Start date cannot be after end date',
          path: ['discount_end'],
        })
      }
    }

    if (data.discount_type === 'ONLINE_PAYMENT') {
      if (data.payment_method && data.payment_method.toUpperCase() !== 'ONLINE') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Payment method must be ONLINE for online payment discounts',
          path: ['payment_method'],
        })
      }
    }
  })

export function normalizeDiscountWriteData(
  parsed: z.infer<typeof discountPayloadSchema>
) {
  const isOnlinePayment = parsed.discount_type === 'ONLINE_PAYMENT'

  return {
    name: parsed.name,
    discount_type: parsed.discount_type,
    code: isOnlinePayment ? null : parsed.code || null,
    inPercent: Boolean(parsed.inPercent),
    discount_persent: parsed.discount_persent,
    discount_start: parsed.discount_start || null,
    discount_end: parsed.discount_end || null,
    is_active: parsed.is_active !== false,
    show_on_product_card: isOnlinePayment ? Boolean(parsed.show_on_product_card) : Boolean(parsed.show_on_product_card),
    payment_method: isOnlinePayment ? 'ONLINE' : parsed.payment_method || null,
    isMinimumRequirement: Boolean(parsed.isMinimumRequirement),
    purchase_amount: parsed.isMinimumRequirement ? (parsed.purchase_amount ?? 0) : null,
    quantity: parsed.isMinimumRequirement ? (parsed.quantity ?? 0) : null,
    user: parsed.user || null,
    limit_per_customer: Boolean(parsed.limit_per_customer),
  }
}

