/**
 * Claim that only the OTP-verified login in `@/auth` puts into the session JWT.
 * Sessions issued before server-side OTP checks existed do not carry it, so they
 * are rejected even though their signature is valid. Never derive it from
 * `sub` or `email`: the old login let the caller choose both.
 */
export const ADMIN_USER_ID_CLAIM = 'adminUserId'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUserId(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value)
}

/** Returns the Supabase user id from a decoded session JWT, or null for old/foreign tokens. */
export function getAdminUserId(token: Record<string, unknown> | null | undefined): string | null {
  const id = token?.[ADMIN_USER_ID_CLAIM]
  return isUserId(id) ? id : null
}
