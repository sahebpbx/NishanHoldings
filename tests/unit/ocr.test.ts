import { describe, expect, it } from 'vitest'
import { parseInvoice } from '../../src/features/ocr/parseInvoice'
import { parseSlip } from '../../src/features/ocr/parseSlip'
import { parseDate, parseTime } from '../../src/features/ocr/text'

const lines = (text: string, confidence = 92) => text.trim().split('\n').map((t) => ({ text: t.trim(), confidence }))

describe('dates and times', () => {
  it('reads unambiguous forms and refuses the rest', () => {
    expect(parseDate('2026-12-12')).toBe('2026-12-12')
    expect(parseDate('Dec 3, 2026')).toBe('2026-12-03')
    expect(parseDate('25/11/2026')).toBe('2026-11-25')
    expect(parseDate('03/04/2026')).toBeNull()
    expect(parseDate('2026-02-30')).toBeNull()
    expect(parseTime('7:30 PM')).toBe('19:30')
    expect(parseTime('12 am')).toBe('00:00')
    expect(parseTime('25:00')).toBeNull()
    expect(parseTime('-')).toBeNull()
  })
})

describe('slip text', () => {
  // As Tesseract returned it for the printed sample
  const printed = `
    Maple Sample Excavating Inc. No. Pv-10482
    Hauling order slip + FICTIONAL SAMPLE
    DATE 2026-12-12
    START TIME 17:00
    END TIME 19:00
    PICKUP Pit 4, 1200 Quarry Line, Milton
    DELIVER TO 85 Gravel Road, Mississauga
    MATERIAL Gravel (Granular A)
    WEIGHT PER LOAD 14.5 t
    NO. OF LOADS 3
    TRUCK NO.
    DRIVER
    AMOUNT (BEFORE TAX) $975.00
    CUSTOMER SIGNATURE I NT`

  it('fills labelled fields and leaves blank ones empty', () => {
    const { reading } = parseSlip(lines(printed))
    const values = Object.fromEntries(Object.entries(reading).map(([k, v]) => [k, v.value]))
    expect(values).toMatchObject({
      slip_number: 'PV-10482', client_name: 'Maple Sample Excavating Inc.', date: '2026-12-12', start_time: '17:00', end_time: '19:00',
      pickup: 'Pit 4, 1200 Quarry Line, Milton', destination: '85 Gravel Road, Mississauga', material: 'Gravel (Granular A)',
      weight: '14.5', weight_unit: 't', number_of_loads: '3', truck_number: null, driver_name: null, amount: '975.00', signature_present: null,
    })
  })

  it('never reports high confidence', () => {
    const { reading } = parseSlip(lines(printed, 99))
    expect(Object.values(reading).map((v) => v.confidence)).not.toContain('high')
  })

  it('does not take the truck number or load count as the slip number', () => {
    const { reading } = parseSlip(lines('TRUCK NO. 108\nNO. OF LOADS 200'))
    expect(reading.slip_number.value).toBeNull()
    expect(reading.truck_number.value).toBe('108')
  })

  it('finds nothing in unrelated text', () => {
    expect(parseSlip(lines('Thank you for your business\nHave a nice day')).found).toBe(0)
  })
})

describe('invoice text', () => {
  it('takes a single line item as written', () => {
    const found = parseInvoice(lines(`
      Sample Fleet Repair
      Invoice No: 7781
      Invoice Date: 2026-12-01
      Due Date: 2026-12-31
      Brake repair labour 4 110.00 440.00
      Subtotal $440.00
      HST (13%) $57.20
      Total $497.20`))
    expect(found).toMatchObject({ invoice_number: '7781', purchase_date: '2026-12-01', item: 'Brake repair labour', quantity: 4, unit_cost: 110, category: 'truck_repair', tax: 57.2, total: 497.2 })
  })

  it('combines several lines at the subtotal, before tax', () => {
    const found = parseInvoice(lines(`
      Engine oil 2 45.00 90.00
      Oil filter 1 30.00 30.00
      Sub-total 120.00
      HST 15.60
      TOTAL 135.60`))
    expect(found).toMatchObject({ item: 'Engine oil, Oil filter', quantity: 1, unit_cost: 120, category: 'oil_change' })
  })

  it('leaves the cost blank when only a tax-inclusive total is readable', () => {
    const found = parseInvoice(lines('HST 13.00\nTotal 113.00'))
    expect(found.unit_cost).toBeNull()
    expect(found.purchase_date).toBeNull()
    expect(found.notes.join(' ')).toContain('could not be read')
  })
})
