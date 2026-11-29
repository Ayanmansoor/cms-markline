import crypto from 'crypto'
import { buildStorefrontProductBaseUrl } from '@/lib/validations/creator'

export interface ReferralTokenPayload {
  rc: string
  ass: string
  pi: string
  ci?: string
}

function getEncryptionKey(): Buffer {
  const secret =
    process.env.CREATOR_ATTRIBUTION_SECRET ||
    process.env.AUTH_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    ''

  if (!secret) {
    throw new Error('Server encryption secret is not configured')
  }

  return crypto.createHash('sha256').update(secret).digest()
}

/**
 * Encrypts { rc, ass, pi } using AES-256-GCM into a compact URL-safe token.
 * Only the server can decrypt or verify this token.
 */
export function encryptReferralPayload(payload: ReferralTokenPayload): string {
  const key = getEncryptionKey()
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)

  const plaintext = JSON.stringify(payload)
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const authTag = cipher.getAuthTag()

  return Buffer.concat([iv, authTag, encrypted]).toString('base64url')
}

/**
 * Decrypts and verifies an opaque `?rt=...` referral token server-side.
 * Returns null if the token is invalid or tampered with.
 */
export function decryptReferralToken(token: string): ReferralTokenPayload | null {
  try {
    if (!token || typeof token !== 'string') return null
    const raw = Buffer.from(token.trim(), 'base64url')
    if (raw.length < 12 + 16 + 2) return null

    const iv = raw.subarray(0, 12)
    const authTag = raw.subarray(12, 28)
    const ciphertext = raw.subarray(28)

    const key = getEncryptionKey()
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv)
    decipher.setAuthTag(authTag)

    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8')
    const parsed = JSON.parse(decrypted)

    if (!parsed?.rc || !parsed?.ass || !parsed?.pi) return null
    return {
      rc: String(parsed.rc),
      ass: String(parsed.ass),
      pi: String(parsed.pi),
      ...(parsed.ci ? { ci: String(parsed.ci) } : {}),
    }
  } catch {
    return null
  }
}

export function buildEncryptedReferralUrl(
  productSlug: string | null | undefined,
  payload: ReferralTokenPayload
): string {
  const rt = encryptReferralPayload(payload)
  const basePath = buildStorefrontProductBaseUrl(productSlug)
  return `${basePath}?rt=${rt}`
}

