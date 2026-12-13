import { toast } from 'sonner'
import { backend } from './backend'
import type { Bucket } from './backend/types'
import { friendlyError } from './errors'

export const MAX_FILE_BYTES = 10 * 1024 * 1024
export const DOCUMENT_TYPES = 'image/jpeg,image/png,image/webp,application/pdf'

/** Every upload gets a new path, so an existing file is never overwritten. */
export async function uploadFile(bucket: Bucket, file: File): Promise<string> {
  if (!DOCUMENT_TYPES.split(',').includes(file.type)) throw new Error('Use a JPG, PNG, WebP or PDF file.')
  if (file.size > MAX_FILE_BYTES) throw new Error('The file is larger than 10 MB.')
  const name = file.name.replace(/[^\w.-]+/g, '_').slice(-80)
  const path = `${crypto.randomUUID()}/${name}`
  await backend.upload(bucket, path, file)
  return path
}

export async function openFile(bucket: Bucket, path: string) {
  // Open the tab during the click so the browser does not block it
  const tab = window.open('', '_blank')
  try {
    const url = await backend.fileUrl(bucket, path)
    if (tab) tab.location.href = url
  } catch (error) {
    tab?.close()
    toast.error(friendlyError(error))
  }
}
