import type { SlipField, SlipReading, SlipValue } from '../../../supabase/functions/_shared/slip'
import { amounts, parseDate, parseTime, type TextLine } from './text'

type Parse = (rest: string) => string | null

const words: Parse = (rest) => (/[A-Za-z0-9]/.test(rest) ? rest : null)
const count: Parse = (rest) => rest.match(/^\d{1,3}\b/)?.[0] ?? null

// A label must start its line, so ordinary words elsewhere on the slip are not mistaken for one
const LABELS: Partial<Record<SlipField, [RegExp, Parse]>> = {
  client_name: [/^(?:customer|client|bill(?:ed)? to|sold to)(?: name)?\b(?! ?(?:signature|sign\b|copy|po\b|#|no\b))/i, words],
  date: [/^(?:load |ticket |work )?date\b/i, parseDate],
  start_time: [/^(?:start(?: time)?|time in)\b/i, parseTime],
  end_time: [/^(?:end(?: time)?|finish(?: time)?|time out)\b/i, parseTime],
  pickup: [/^(?:pick ?-?up(?: location| address| site)?|from|loading (?:site|at)|loaded at|source)\b/i, words],
  destination: [/^(?:deliver(?:y)?(?: to| address| site)?|destination|dump(?:ing)? (?:site|at)|drop ?-?off|to)\b/i, words],
  material: [/^(?:material|product|commodity)\b/i, words],
  number_of_loads: [/^(?:(?:no\.?|number|#) ?of loads|total loads|load count|loads|trips)\b/i, count],
  truck_number: [/^(?:truck|unit|vehicle)(?: (?:no\.?|number|#))?(?![a-z])/i, (rest) => rest.match(/^[A-Za-z]{0,3}-?\d{1,6}\b/)?.[0] ?? null],
  driver_name: [/^(?:driver|operator)(?:'?s)?(?: name)?\b/i, (rest) => (/^[A-Za-z][A-Za-z .'-]+$/.test(rest) ? rest : null)],
  amount: [/^(?:amount|total amount|total|price)(?: \(before tax\))?(?![a-z])/i, (rest) => amounts(rest)[0]?.toFixed(2) ?? null],
}

const confidenceOf = (line: TextLine) => (line.confidence >= 80 ? ('medium' as const) : ('low' as const))

/**
 * Picks slip fields out of plain text by their printed labels. OCR can misread a character while
 * being sure of itself, so nothing is ever "high": a person checks every filled field.
 */
export function parseSlip(input: TextLine[], ownName = ''): { reading: SlipReading; found: number } {
  const lines = input.map((l) => ({ ...l, text: l.text.replace(/^[^A-Za-z0-9#]+/, '').replace(/\s+/g, ' ').trim() }))
  const blank = (): SlipValue => ({ value: null, confidence: 'low' })
  const reading = {
    slip_number: blank(), client_name: blank(), date: blank(), start_time: blank(), end_time: blank(), pickup: blank(),
    destination: blank(), material: blank(), weight: blank(), weight_unit: blank(), number_of_loads: blank(),
    truck_number: blank(), driver_name: blank(), amount: blank(),
    signature_present: { value: null, confidence: 'low' },
  } as SlipReading
  const set = (field: SlipField, value: string, line: TextLine) => {
    if (reading[field].value === null) reading[field] = { value, confidence: confidenceOf(line) }
  }

  for (const line of lines) {
    for (const [field, [label, parse]] of Object.entries(LABELS) as [SlipField, [RegExp, Parse]][]) {
      const hit = line.text.match(label)
      if (!hit) continue
      const value = parse(line.text.slice(hit[0].length).replace(/^[\s:.\-–—_|=]+/, '').replace(/[\s|_]+$/, ''))
      if (value) set(field, value, line)
    }

    const weight = line.text.match(/^(?:net |gross )?(?:weight|tonnage|net)\b.*?(\d+(?:\.\d+)?)\s*(tonnes?|tons?|mt|t|kg|m3|m³)?(?![a-z0-9])/i)
    if (weight) {
      set('weight', weight[1], line)
      const unit = weight[2]?.toLowerCase()
      if (unit) set('weight_unit', unit === 'kg' ? 'kg' : unit.startsWith('m') && unit !== 'mt' ? 'm3' : 't', line)
    }

    // "Truck no." and "No. of loads" are not the slip's own number
    if (!/^(?:truck|unit|vehicle)|of loads/i.test(line.text)) {
      const number = line.text.match(/(?:\b(?:slip|ticket|order)\s*(?:no\.?|number|#)?|\bno\.|#)\s*[:#]?\s*([A-Za-z]{0,4}-?\d{3,}[A-Za-z0-9-]*)/i)
      if (number) set('slip_number', number[1].toUpperCase(), line)
    }
  }

  // Printed order slips often carry the client's name as a heading rather than in a labelled field
  if (!reading.client_name.value) {
    const heading = lines.slice(0, 4).find((l) => /\b(?:inc|ltd|limited|corp|corporation|company|co)\b\.?/i.test(l.text)
      && !(ownName && l.text.toLowerCase().includes(ownName.toLowerCase().split(' ')[0])))
    if (heading) set('client_name', heading.text.replace(/\s+(?:(?:slip|ticket|order)\s*)?(?:no\.|#).*$/i, ''), heading)
  }

  const found = Object.values(reading).filter((v) => v.value !== null).length
  return { reading, found }
}
