import { describe, expect, it } from 'vitest'
import { addDays, age, dateKey, fromInputDateTime, setTimeZone, toCsv, toInputDateTime } from '../../src/lib/format'
import { loadWarnings } from '../../src/lib/warnings'
import { matchClients, matchDriver, matchTruck, readingToForm } from '../../src/features/slips/reading'
import { sampleReading } from '../../src/features/slips/samples'
import { groupLoads } from '../../src/features/reports/aggregate'
import type { Client, Driver, Load, Truck } from '../../src/lib/types'

const clients = [{ id: 'c1', business_name: 'Placeholder Paving Co.' }, { id: 'c2', business_name: 'Maple Sample Excavating Inc.' }] as Client[]
const trucks = [{ id: 't1', unit_no: 'T-108' }] as Truck[]
const drivers = [{ id: 'd1', full_name: 'Quinn Sampleton' }, { id: 'd2', full_name: 'Jordan Sample' }] as Driver[]

describe('time zones', () => {
  setTimeZone('America/Toronto')
  it('reads wall time in the company zone, across daylight saving', () => {
    expect(fromInputDateTime('2026-01-15T09:00')).toBe('2026-01-15T14:00:00.000Z')
    expect(fromInputDateTime('2026-07-15T09:00')).toBe('2026-07-15T13:00:00.000Z')
    expect(toInputDateTime('2026-07-16T02:30:00Z')).toBe('2026-07-15T22:30')
    expect(dateKey('2026-07-16T02:30:00Z')).toBe('2026-07-15')
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01')
    expect(age(null)).toBeNull()
  })
})

describe('warnings', () => {
  const load = { weight: 15, weight_unit: 't' as const, scheduled_pickup: '2026-06-10T14:00:00Z' }
  const truck = { unit_no: 'T-1', max_load_t: 13, status: 'active', insurance_expiry: '2026-06-09', inspection_expiry: '2027-01-01' } as Truck
  it('flags over-limit loads and expired documents', () => {
    const found = loadWarnings(load, { truck, driver: { full_name: 'A', licence_expiry: '2026-01-01' } as Driver })
    expect(found).toHaveLength(3)
    expect(found[0]).toContain('over the 13 t limit')
  })
  it('uses the trailer limit when there is a trailer, and converts kg', () => {
    const trailer = { unit_no: 'TR-1', max_load_t: 30, status: 'active' } as Truck
    expect(loadWarnings({ ...load, weight: 15000, weight_unit: 'kg' }, { truck: { ...truck, insurance_expiry: null }, trailer })).toEqual([])
  })
})

describe('slip matching', () => {
  it('matches clients, ignoring legal suffixes and allowing abbreviations', () => {
    expect(matchClients('PLACEHOLDER PAVING', clients)[0]).toMatchObject({ exact: true, client: { id: 'c1' } })
    expect(matchClients('Placeholder Pav.', clients)[0]).toMatchObject({ exact: false, client: { id: 'c1' } })
    expect(matchClients('Unrelated Builders', clients)).toEqual([])
  })
  it('matches trucks and drivers only when unambiguous', () => {
    expect(matchTruck('108', trucks)?.id).toBe('t1')
    expect(matchTruck('999', trucks)).toBeUndefined()
    expect(matchDriver('Q. Sampleton', drivers)?.id).toBe('d1')
    expect(matchDriver('Sam', drivers)).toBeUndefined()
  })
  it('leaves unreadable values empty and flags them', () => {
    const result = readingToForm(sampleReading('handwritten', '2026-06-10'), { clients, trucks, drivers })
    expect(result.values).toMatchObject({ client_id: '', price: '', scheduled_pickup: '2026-06-10T18:00', truck_id: 't1', driver_id: 'd1' })
    expect(result.flags).toMatchObject({ client_id: 'unmatched', scheduled_delivery: 'unreadable', weight: 'low', dest_address: 'medium' })
  })
  it('never invents a date from an incomplete one', () => {
    const reading = sampleReading('printed', '2026-06-10')
    reading.date = { value: 'June 10', confidence: 'low' }
    const result = readingToForm(reading, { clients, trucks, drivers })
    expect(result.values.scheduled_pickup).toBe('')
    expect(result.flags.scheduled_pickup).toBe('unreadable')
  })
})

describe('reports and export', () => {
  it('adds money in cents and ignores cancelled loads', () => {
    const load = (status: string, subtotal: number) => ({ status, subtotal, tax_amount: 0, distance: 1, client_id: 'c', client_name: 'C' }) as Load
    const [group] = groupLoads([load('completed', 0.1), load('invoiced', 0.2), load('cancelled', 9), load('assigned', 5)], (l) => [l.client_id, l.client_name])
    expect(group).toMatchObject({ loads: 3, revenue: 0.3 })
  })
  it('quotes CSV and defuses spreadsheet formulas', () => {
    expect(toCsv([['a,b', '=1+1', -5, null]])).toBe('"a,b",\'=1+1,-5,')
  })
})
