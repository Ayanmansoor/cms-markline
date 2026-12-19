import { getServiceSupabaseClient } from '@/lib/auth/service-client'

// One source of truth for the Shiprocket token: the shiprocket_token table.
// The daily cron (app/api/cron/shiprocket-token) and Settings > Shiprocket > Authenticate write it;
// this file reads it, and signs in again (and stores the new token) when there is no valid one
// or Shiprocket answers 401 or 498. The token itself is never logged.

const DAY_MS = 24 * 60 * 60 * 1000
const TOKEN_TTL_DAYS = 10 // same as the cron and the authenticate route
const EXPIRY_MARGIN_MS = 5 * 60 * 1000 // a token that expires within 5 minutes is not used

function apiUrl(): string {
  const url = process.env.SHIPROCKET_API_URL
  if (!url) throw new Error('SHIPROCKET_API_URL is not configured')
  return url.replace(/\/+$/, '')
}

/** Newest stored token that has not expired, or null. */
async function readStoredToken(): Promise<string | null> {
  try {
    const supabase = getServiceSupabaseClient()
    const { data, error } = await supabase
      .from('shiprocket_token')
      .select('id, token_value, expires_at')
      .gt('expires_at', new Date(Date.now() + EXPIRY_MARGIN_MS).toISOString())
      .order('created_at', { ascending: false })
      .limit(1)
    if (error) {
      console.error('[Shiprocket] Could not read the stored token:', error.message)
      return null
    }
    const token = data?.[0]?.token_value
    return typeof token === 'string' && token ? token : null
  } catch (err) {
    console.error('[Shiprocket] Could not read the stored token:', err instanceof Error ? err.message : 'unknown error')
    return null
  }
}

/** Saves a token like the cron does (one row, expires in 10 days). A failure is logged, not thrown. */
async function storeToken(token: string): Promise<void> {
  try {
    const supabase = getServiceSupabaseClient()
    const { data: inserted, error } = await supabase
      .from('shiprocket_token')
      .insert({
        token_value: token,
        expires_at: new Date(Date.now() + TOKEN_TTL_DAYS * DAY_MS).toISOString(),
      })
      .select('id')
      .single()
    if (error || !inserted) {
      console.error('[Shiprocket] New token could not be stored:', error?.message || 'no row returned')
      return
    }
    // Remove the older rows only, so a token stored by another request at the same time stays.
    const { error: deleteErr } = await supabase.from('shiprocket_token').delete().lt('id', inserted.id)
    if (deleteErr) console.error('[Shiprocket] Old tokens could not be removed:', deleteErr.message)
  } catch (err) {
    console.error('[Shiprocket] New token could not be stored:', err instanceof Error ? err.message : 'unknown error')
  }
}

// Requests in the same server process that need a new token share one login.
let loginInFlight: Promise<string> | null = null

/** Signs in to Shiprocket, stores the token and returns it. Throws when the login fails. */
export function refreshShiprocketToken(): Promise<string> {
  if (loginInFlight) return loginInFlight
  loginInFlight = (async () => {
    const email = process.env.SHIPROCKET_API_EMAIL
    const password = process.env.SHIPROCKET_API_PASSWORD

    const response = await fetch(`${apiUrl()}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
      cache: 'no-store',
    })
    const data = await response.json().catch(() => null)
    if (!response.ok || typeof data?.token !== 'string' || !data.token) {
      console.error(`[Shiprocket] Login failed (HTTP ${response.status})`)
      throw new Error(`Failed to authenticate with Shiprocket (HTTP ${response.status}). Check SHIPROCKET_API_EMAIL, SHIPROCKET_API_PASSWORD and that the API user is active.`)
    }
    await storeToken(data.token)
    console.log('[Shiprocket] Signed in and stored a new token')
    return data.token as string
  })().finally(() => {
    loginInFlight = null
  })
  return loginInFlight
}

/** Valid token from the shiprocket_token table, or a new one from a fresh login. */
export async function getShiprocketToken(): Promise<string> {
  return (await readStoredToken()) || (await refreshShiprocketToken())
}

/**
 * Calls the Shiprocket API (path such as '/orders/cancel') with the stored token.
 * When Shiprocket answers 401 or 498 it signs in again once, stores the new token and retries once.
 * Throws only when no token can be obtained or the network call fails.
 */
export async function shiprocketFetch(
  path: string,
  init: { method?: string; body?: string; headers?: Record<string, string> } = {}
): Promise<Response> {
  const url = `${apiUrl()}${path}`
  const send = (token: string) =>
    fetch(url, {
      method: init.method || 'GET',
      body: init.body,
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json', ...init.headers, Authorization: `Bearer ${token}` },
    })

  const response = await send(await getShiprocketToken())
  // 401 is the normal "token expired" answer; the Shiprocket sandbox answers an invalid token with 498.
  if (response.status !== 401 && response.status !== 498) return response

  console.warn(`[Shiprocket] ${path.split('?')[0]} answered ${response.status}; signing in again`)
  return send(await refreshShiprocketToken())
}
