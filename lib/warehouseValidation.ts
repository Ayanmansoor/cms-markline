// Warehouse (Shiprocket pickup address) checks, shared by the Settings form, the warehouse API
// and shipment creation. No server-only imports: client components use it too.

/** 10-digit Indian mobile number. */
export const WAREHOUSE_PHONE_RE = /^[6-9]\d{9}$/
export const WAREHOUSE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
/** Indian PIN code: 6 digits, not starting with 0. */
export const WAREHOUSE_PINCODE_RE = /^[1-9]\d{5}$/
/** Shiprocket's addpickup refuses shorter pickup addresses. */
export const WAREHOUSE_ADDRESS_MIN_LENGTH = 10

/** Strips spaces and dashes and an optional +91 / 91 / 0 prefix; null when it is not a valid mobile. */
export function normalizeWarehousePhone(raw: unknown): string | null {
  let phone = String(raw ?? '').replace(/[\s-]/g, '')
  if (phone.startsWith('+91')) phone = phone.slice(3)
  else if (phone.length === 12 && phone.startsWith('91')) phone = phone.slice(2)
  else if (phone.length === 11 && phone.startsWith('0')) phone = phone.slice(1)
  return WAREHOUSE_PHONE_RE.test(phone) ? phone : null
}

export interface WarehouseFields {
  name?: unknown
  contactPerson?: unknown
  phone?: unknown
  email?: unknown
  addressLine1?: unknown
  city?: unknown
  state?: unknown
  pincode?: unknown
}

export type WarehouseField = keyof WarehouseFields

export interface WarehouseProblem {
  field: WarehouseField
  message: string
}

const LABELS: Record<WarehouseField, string> = {
  name: 'Warehouse name',
  contactPerson: 'Contact person',
  phone: 'Phone number',
  email: 'Email',
  addressLine1: 'Address line 1',
  city: 'City',
  state: 'State',
  pincode: 'Pincode',
}

const ORDER: WarehouseField[] = ['name', 'contactPerson', 'phone', 'email', 'addressLine1', 'city', 'state', 'pincode']

/**
 * Problems with the given warehouse fields, in form order. With `partial`, fields that are
 * undefined are skipped (an update that does not send them keeps the stored value).
 */
export function warehouseProblems(input: WarehouseFields, { partial = false } = {}): WarehouseProblem[] {
  const problems: WarehouseProblem[] = []
  for (const field of ORDER) {
    const raw = input[field]
    if (partial && raw === undefined) continue
    const value = typeof raw === 'string' || typeof raw === 'number' ? String(raw).trim() : ''
    if (!value) {
      problems.push({ field, message: `${LABELS[field]} is required` })
      continue
    }
    if (field === 'phone' && !normalizeWarehousePhone(value)) {
      problems.push({ field, message: 'Phone number must be a 10-digit Indian mobile number (starting with 6-9)' })
    } else if (field === 'email' && !WAREHOUSE_EMAIL_RE.test(value)) {
      problems.push({ field, message: 'Email must be a valid email address' })
    } else if (field === 'pincode' && !WAREHOUSE_PINCODE_RE.test(value)) {
      problems.push({ field, message: 'Pincode must be a 6-digit Indian PIN code' })
    } else if (field === 'addressLine1' && value.length < WAREHOUSE_ADDRESS_MIN_LENGTH) {
      problems.push({ field, message: `Address line 1 must be at least ${WAREHOUSE_ADDRESS_MIN_LENGTH} characters` })
    }
  }
  return problems
}

/** Same checks for a warehouses table row. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function warehouseRowProblems(row: Record<string, any>): WarehouseProblem[] {
  return warehouseProblems({
    name: row.name ?? '',
    contactPerson: row.contact_person ?? '',
    phone: row.phone ?? '',
    email: row.email ?? '',
    addressLine1: row.address_line_1 ?? '',
    city: row.city ?? '',
    state: row.state ?? '',
    pincode: row.pincode ?? '',
  })
}
