import { createHash, timingSafeEqual } from 'crypto'

/** Constant-time comparison. Fails closed when either side is missing. */
export function secretsMatch(
  provided: string | null | undefined,
  expected: string | null | undefined
): boolean {
  if (!provided || !expected) return false
  const digest = (value: string) => createHash('sha256').update(value).digest()
  return timingSafeEqual(digest(provided), digest(expected))
}

/**
 * True when the request carries the `x-internal-secret` shared with the storefront server.
 * Defaults to CREATOR_ATTRIBUTION_SECRET only; returns false when it is not configured.
 */
export function hasInternalSecret(
  request: Request,
  expected: string | undefined = process.env.CREATOR_ATTRIBUTION_SECRET
): boolean {
  return secretsMatch(request.headers.get('x-internal-secret'), expected)
}
