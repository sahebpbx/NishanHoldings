import { amounts, parseDate, type TextLine } from './text'

export interface InvoiceReading {
  invoice_number: string | null
  purchase_date: string | null
  item: string | null
  quantity: number | null
  unit_cost: number | null
  category: 'truck_repair' | 'trailer_repair' | 'oil_change' | null
  tax: number | null
  total: number | null
  notes: string[]
}

const cents = (n: number) => Math.round(n * 100)
const money = (n: number) => `$${n.toFixed(2)}`

/** Picks a purchase out of a vendor invoice. Amounts are taken as written, never worked out. */
export function parseInvoice(input: TextLine[]): InvoiceReading {
  const lines = input.map((l) => l.text.replace(/\s+/g, ' ').trim()).filter(Boolean)
  const lastAmount = (label: RegExp) => {
    const line = lines.filter((l) => label.test(l)).at(-1)
    return line ? (amounts(line).at(-1) ?? null) : null
  }
  const subtotal = lastAmount(/^\W*sub[ -]?total\b/i)
  const tax = lastAmount(/^\W*(?:hst|gst|pst|qst|(?:sales )?tax)\b/i)
  const total = lastAmount(/^\W*(?:grand total|invoice total|total(?! tax)|amount due|balance due)\b/i)

  const dated = lines.find((l) => /\bdate\b/i.test(l) && !/due/i.test(l) && parseDate(l)) ?? lines.find((l) => !/due/i.test(l) && parseDate(l))
  const number = lines.map((l) => l.match(/\binvoice\s*(?:no\.?|number|#)?\s*[:#]?\s*([A-Za-z]{0,4}-?\d[A-Za-z0-9-]*)/i))
    .find((m) => m && !parseDate(m[1]))?.[1] ?? null

  // A line item is trusted only when quantity × price matches its own amount
  const items = lines.flatMap((line) => {
    const m = line.match(/^(.*?[A-Za-z].*?)[\s|]+(\d+(?:\.\d+)?)[\s|]+\$?\s?([\d,]+\.\d{2})[\s|]+\$?\s?([\d,]+\.\d{2})$/)
    if (!m) return []
    const [quantity, price, amount] = [+m[2], +m[3].replaceAll(',', ''), +m[4].replaceAll(',', '')]
    return quantity > 0 && Math.abs(cents(quantity * price) - cents(amount)) <= 1 ? [{ item: m[1].trim(), quantity, price, amount }] : []
  })

  const notes: string[] = []
  const itemSum = items.reduce((sum, i) => sum + cents(i.amount), 0) / 100
  const label = number ? `Invoice ${number}` : null
  let item = label, quantity: number | null = null, unit_cost: number | null = null

  if (items.length === 1 && (subtotal === null || cents(subtotal) === cents(items[0].amount))) {
    ({ item, quantity, price: unit_cost } = items[0])
  } else if (subtotal !== null) {
    quantity = 1
    unit_cost = subtotal
    if (items.length) item = items.map((i) => i.item).join(', ').slice(0, 200)
  } else if (items.length && (total === null || cents(itemSum + (tax ?? 0)) === cents(total))) {
    quantity = 1
    unit_cost = itemSum
    item = items.map((i) => i.item).join(', ').slice(0, 200)
  } else if (total !== null && tax === null) {
    quantity = 1
    unit_cost = total
    notes.push('Only a total was found. Check whether it includes tax.')
  } else {
    notes.push('The amount before tax could not be read. Enter it from the invoice.')
  }
  if (tax !== null) notes.push(`Tax on the invoice: ${money(tax)} (not included in the unit cost).`)
  if (total !== null) notes.push(`Invoice total: ${money(total)}.`)

  const all = lines.join(' ').toLowerCase()
  const category = /oil change|lube|oil filter/.test(all) ? 'oil_change'
    : /trailer/.test(all) ? 'trailer_repair'
    : /repair|brake|tire|tyre|labour|hydraulic/.test(all) ? 'truck_repair' : null

  return { invoice_number: number, purchase_date: dated ? parseDate(dated) : null, item, quantity, unit_cost, category, tax, total, notes }
}
