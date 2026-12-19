/** Escapes text for use inside HTML element content and quoted attributes. */
export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** Only http(s) links are allowed in emails; anything else becomes an empty string. */
export function safeUrl(value: unknown): string {
  const url = String(value ?? '').trim()
  return /^https?:\/\//i.test(url) ? url : ''
}
