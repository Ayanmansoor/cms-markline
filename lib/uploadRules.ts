// Shared image upload rules. Safe to import on the client and the server.

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024 // 2 MB

// extension -> allowed MIME types
export const ALLOWED_IMAGE_TYPES: Record<string, string[]> = {
  jpg: ['image/jpeg'],
  jpeg: ['image/jpeg'],
  png: ['image/png'],
  webp: ['image/webp'],
  avif: ['image/avif'],
  gif: ['image/gif'],
}

export const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp,image/avif,image/gif,.jpg,.jpeg,.png,.webp,.avif,.gif'

export const IMAGE_HINT = 'Max 2 MB · JPG, PNG, WebP, AVIF, GIF'

export const IMAGE_TOO_LARGE_MESSAGE = 'Image is too large. Maximum size is 2 MB.'
export const IMAGE_TYPE_MESSAGE = 'Only JPG, PNG, WebP, AVIF or GIF images are allowed.'

export type ImageCheckResult =
  | { ok: true; ext: string }
  | { ok: false; reason: string; status: 400 | 413 }

export function checkImageFile(file: { name?: string; size: number; type?: string }): ImageCheckResult {
  const name = typeof file.name === 'string' ? file.name : ''
  const dot = name.lastIndexOf('.')
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : ''
  const allowedMimes = Object.prototype.hasOwnProperty.call(ALLOWED_IMAGE_TYPES, ext)
    ? ALLOWED_IMAGE_TYPES[ext]
    : null
  const mime = (file.type || '').toLowerCase()

  if (!allowedMimes || !allowedMimes.includes(mime)) {
    return { ok: false, reason: IMAGE_TYPE_MESSAGE, status: 400 }
  }
  if (!(file.size > 0)) {
    return { ok: false, reason: 'The image file is empty.', status: 400 }
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return { ok: false, reason: IMAGE_TOO_LARGE_MESSAGE, status: 413 }
  }
  return { ok: true, ext }
}

// Returns the cleaned folder ('' when none), or null when the folder is not allowed.
export function sanitizeUploadFolder(folder: unknown): string | null {
  if (folder === null || folder === undefined) return ''
  if (typeof folder !== 'string') return null
  const trimmed = folder.trim().replace(/^\/+|\/+$/g, '')
  if (trimmed === '') return ''
  if (trimmed.length > 100) return null
  const segments = trimmed.split('/')
  for (const seg of segments) {
    if (!/^[A-Za-z0-9_-]+$/.test(seg)) return null
  }
  return segments.join('/')
}

// Reads the server error message from a failed upload response (fetch or axios).
export function uploadErrorMessage(err: unknown, fallback = 'Image upload failed'): string {
  const anyErr = err as any
  const fromAxios = anyErr?.response?.data?.error
  if (typeof fromAxios === 'string' && fromAxios) return fromAxios
  if (anyErr?.response?.status === 413) return IMAGE_TOO_LARGE_MESSAGE
  if (typeof anyErr?.message === 'string' && anyErr.message) return anyErr.message
  return fallback
}
