// Small parsers shared by the slip and invoice readers. A value that could mean two things is left out.
export interface TextLine { text: string; confidence: number }

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

function iso(year: number, month: number, day: number) {
  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null
  return date.toISOString().slice(0, 10)
}

export function parseDate(text: string): string | null {
  let m = text.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/)
  if (m) return iso(+m[1], +m[2], +m[3])
  m = text.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2})\b/)
  if (m) {
    const [a, b] = [+m[1], +m[2]]
    // 03/04/2026 could be March or April, so it is not read
    if (a > 12) return iso(+m[3], b, a)
    if (b > 12 || a === b) return iso(+m[3], a, b)
    return null
  }
  const month = (name: string) => MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1
  m = text.match(/\b([A-Za-z]{3,9})\.? (\d{1,2}),? (20\d{2})\b/)
  if (m && month(m[1])) return iso(+m[3], month(m[1]), +m[2])
  m = text.match(/\b(\d{1,2})[ -]([A-Za-z]{3,9})\.?,?[ -](20\d{2})\b/)
  if (m && month(m[2])) return iso(+m[3], month(m[2]), +m[1])
  return null
}

export function parseTime(text: string): string | null {
  const m = text.match(/\b(\d{1,2})[:h.](\d{2})\s*([ap])?\.?(?:m\b)?/i) ?? text.match(/\b(\d{1,2})()\s*([ap])\.?m\b/i)
  if (!m) return null
  let hour = +m[1]
  const minute = +(m[2] || 0)
  const half = m[3]?.toLowerCase()
  if (half) {
    if (hour < 1 || hour > 12) return null
    hour = (hour % 12) + (half === 'p' ? 12 : 0)
  }
  return hour < 24 && minute < 60 ? `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}` : null
}

/** Every amount written with cents, in order */
export const amounts = (text: string) => Array.from(text.matchAll(/\d{1,3}(?:,\d{3})+\.\d{2}\b|\d+\.\d{2}\b/g), (m) => Number(m[0].replaceAll(',', '')))
