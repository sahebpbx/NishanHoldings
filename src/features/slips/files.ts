import { DOCUMENT_TYPES, MAX_FILE_BYTES } from '@/lib/files'

const MAX_EDGE = 2000

export function checkSlipFile(file: File): string | null {
  if (/heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name))
    return 'HEIC photos are not supported. On iPhone choose Settings → Camera → Formats → Most Compatible, or share the photo as JPEG.'
  if (!DOCUMENT_TYPES.split(',').includes(file.type)) return 'Use a JPG, PNG, WebP or PDF file.'
  if (file.size > MAX_FILE_BYTES) return 'The file is larger than 10 MB.'
  if (!file.size) return 'The file is empty.'
  return null
}

/** Returns a smaller JPEG for reading when a photo is large, otherwise null. The original is kept as is. */
export async function downscale(file: File): Promise<File | null> {
  if (!file.type.startsWith('image/')) return null
  const bitmap = await createImageBitmap(file).catch(() => null)
  if (!bitmap) throw new Error('This image could not be opened. It may be damaged.')
  const scale = MAX_EDGE / Math.max(bitmap.width, bitmap.height)
  if (scale >= 1 && file.size <= 3 * 1024 * 1024) return null
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * Math.min(scale, 1))
  canvas.height = Math.round(bitmap.height * Math.min(scale, 1))
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85))
  return blob ? new File([blob], 'reading.jpg', { type: 'image/jpeg' }) : null
}

export async function sha256(blob: Blob) {
  const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}
