export type Row = Record<string, unknown>

export interface Query {
  eq?: Row
  in?: Record<string, unknown[]>
  gte?: Row
  lte?: Row
  order?: { column: string; ascending?: boolean }
  limit?: number
}

export interface Session {
  userId: string
  email: string
}

export type Bucket = 'slips' | 'contracts' | 'receipts' | 'cheques'
export type FunctionName = 'admin-users' | 'read-slip'

/** The whole server surface the app uses. Implemented by Supabase and by the local demo database. */
export interface Backend {
  mode: 'local' | 'supabase'
  list<T>(table: string, query?: Query): Promise<T[]>
  insert<T>(table: string, row: Row): Promise<T>
  update<T>(table: string, id: string | number, patch: Row, key?: string): Promise<T>
  remove(table: string, id: string): Promise<void>
  rpc<T>(fn: string, args: Row): Promise<T>
  getSession(): Promise<Session | null>
  onAuthChange(callback: () => void): () => void
  signIn(email: string, password: string): Promise<void>
  signOut(): Promise<void>
  requestPasswordReset(email: string): Promise<void>
  updatePassword(password: string): Promise<void>
  upload(bucket: Bucket, path: string, file: Blob): Promise<void>
  fileUrl(bucket: Bucket, path: string): Promise<string>
  invoke<T>(fn: FunctionName, body: Row): Promise<T>
  /** Local demo mode only */
  demoAccounts?: { label: string; email: string; password: string }[]
  resetDemo?(): Promise<void>
  seededOn?(): string | null
}
