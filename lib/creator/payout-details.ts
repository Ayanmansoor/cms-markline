import type { PayoutDetailsRow } from '@/lib/validations/creator'

/** Columns read from public.creator_payout_details (service role only: RLS has no policies). */
export const PAYOUT_DETAILS_COLUMNS =
  'creator_id, payout_method, account_holder_name, bank_name, account_number, ifsc_code, upi_id, pan_number, created_at, updated_at'

export type StoredPayoutDetails = PayoutDetailsRow & {
  creator_id: string
  created_at: string | null
  updated_at: string | null
}

/** "123456784321" -> "XXXXXXXX4321": same length, only the last 4 digits shown. */
export function maskAccountNumber(value: string | null): string | null {
  if (!value) return null
  if (value.length <= 4) return 'X'.repeat(value.length)
  return 'X'.repeat(value.length - 4) + value.slice(-4)
}

/** "ABCDE1234F" -> "XXXXXX234F": only the last 4 of the 10 characters shown. */
export function maskPan(value: string | null): string | null {
  if (!value) return null
  if (value.length <= 4) return 'X'.repeat(value.length)
  return 'X'.repeat(value.length - 4) + value.slice(-4)
}

/**
 * Shape sent to the CMS. Account number and PAN are masked unless `reveal` is set.
 * The UPI ID is a payment address the admin pays to, so it is always shown in full.
 */
export function presentPayoutDetails(row: StoredPayoutDetails, reveal = false) {
  return {
    creator_id: row.creator_id,
    payout_method: row.payout_method,
    account_holder_name: row.account_holder_name,
    bank_name: row.bank_name,
    account_number: reveal ? row.account_number : maskAccountNumber(row.account_number),
    ifsc_code: row.ifsc_code,
    upi_id: row.upi_id,
    pan_number: reveal ? row.pan_number : maskPan(row.pan_number),
    has_account_number: Boolean(row.account_number),
    has_pan: Boolean(row.pan_number),
    revealed: reveal,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }
}

export type PayoutDetailsView = ReturnType<typeof presentPayoutDetails>

/** Check constraints of the table (Supabase script creator_payout_details.sql) mapped to form fields. */
const CONSTRAINT_FIELDS: Record<string, { field: string | null; error: string }> = {
  payout_method_valid: { field: 'payout_method', error: 'Choose bank transfer or UPI' },
  holder_name_valid: { field: 'account_holder_name', error: 'Account holder name is not valid' },
  bank_name_valid: { field: 'bank_name', error: 'Bank name must be 2-100 characters' },
  account_number_valid: { field: 'account_number', error: 'Account number must be 9-18 digits' },
  ifsc_valid: { field: 'ifsc_code', error: 'IFSC code is not valid' },
  upi_valid: { field: 'upi_id', error: 'UPI ID is not valid' },
  pan_valid: { field: 'pan_number', error: 'PAN is not valid' },
  bank_fields_complete: {
    field: null,
    error: 'Bank transfer needs account holder name, bank name, account number and IFSC',
  },
  upi_field_complete: { field: 'upi_id', error: 'UPI ID is required' },
}

/**
 * Maps a Postgres check-constraint failure to a field, using the constraint name only:
 * the error's `details` holds the failing row (including the full account number) and must
 * never be logged or returned.
 */
export function payoutConstraintMessage(errorMessage: string | undefined): {
  field: string | null
  error: string
} {
  const name = /constraint "([^"]+)"/.exec(errorMessage || '')?.[1] || ''
  return CONSTRAINT_FIELDS[name] || { field: null, error: 'Payout details are not valid' }
}
