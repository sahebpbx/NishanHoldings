// Display and input helpers. Instants are shown in the company time zone, not the browser's.
let timeZone = 'America/Toronto'
export const setTimeZone = (tz: string) => { timeZone = tz }

const money = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' })
export const formatMoney = (value: number | null | undefined) => (value == null ? '—' : money.format(value))
export const formatNumber = (value: number | null | undefined, digits = 1) =>
  value == null ? '—' : new Intl.NumberFormat('en-CA', { maximumFractionDigits: digits }).format(value)
export const formatPercent = (rate: number | null | undefined) => (rate == null ? '—' : `${formatNumber(rate * 100, 3)}%`)

const fmt = (options: Intl.DateTimeFormatOptions, value: string | Date, tz = timeZone) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: tz, ...options }).format(new Date(value))

/** A calendar date (yyyy-mm-dd) has no time zone; format it as written */
export const formatDate = (value: string | null | undefined) =>
  value ? fmt({ month: 'short', day: 'numeric', year: 'numeric' }, value.length === 10 ? `${value}T12:00:00Z` : value, value.length === 10 ? 'UTC' : timeZone) : '—'
export const formatDay = (value: string) => fmt({ weekday: 'short', month: 'short', day: 'numeric' }, value)
export const formatTime = (value: string | null | undefined) => (value ? fmt({ hour: 'numeric', minute: '2-digit' }, value) : '—')
export const formatDateTime = (value: string | null | undefined) =>
  value ? fmt({ month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }, value) : '—'

const wallParts = (value: string | Date) => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    }).formatToParts(new Date(value)).map((x) => [x.type, x.value]),
  )
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`
}

/** yyyy-mm-dd of an instant in the company time zone */
export const dateKey = (value: string | Date = new Date()) => wallParts(value).slice(0, 10)
export const toInputDateTime = (value: string | null | undefined) => (value ? wallParts(value) : '')

/** Reads a datetime-local value as company-local wall time and returns an ISO instant */
export function fromInputDateTime(local: string): string {
  const target = Date.parse(`${local.slice(0, 16)}:00Z`)
  let guess = target
  for (let i = 0; i < 2; i++) guess += target - Date.parse(`${wallParts(new Date(guess))}:00Z`)
  return new Date(guess).toISOString()
}

export const addDays = (key: string, days: number) => {
  const d = new Date(`${key}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}
export const daysUntil = (date: string) => Math.round((Date.parse(date) - Date.parse(dateKey())) / 86_400_000)

export function age(dob: string | null): number | null {
  if (!dob) return null
  const today = dateKey()
  return Number(today.slice(0, 4)) - Number(dob.slice(0, 4)) - (today.slice(5) < dob.slice(5) ? 1 : 0)
}

export function downloadCsv(name: string, rows: (string | number | null | undefined)[][]) {
  const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

export const toCsv = (rows: (string | number | null | undefined)[][]) =>
  rows.map((row) => row.map((cell) => {
    let text = cell == null ? '' : String(cell)
    // Stop spreadsheet programs from running a cell as a formula
    if (typeof cell === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`
    return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
  }).join(',')).join('\r\n')
