import type { Backend } from './types'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

export let backend: Backend

/** Supabase when configured, otherwise the in-browser demo database. */
export async function initBackend() {
  if (url && key) {
    const { createSupabaseBackend } = await import('./supabase')
    backend = createSupabaseBackend(url, key)
  } else {
    const { createLocalBackend } = await import('./local')
    backend = createLocalBackend()
  }
}
