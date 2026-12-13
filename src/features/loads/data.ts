import { backend } from '@/lib/backend'
import type { Query } from '@/lib/backend/types'
import { useList } from '@/lib/queries'
import type { Client, Company, Driver, Load, LoadStatus, TaxRate, Trailer, Truck } from '@/lib/types'

export const useLoads = (query: Query = {}, enabled = true) =>
  useList<Load>('v_loads', { order: { column: 'scheduled_pickup' }, ...query }, enabled)
export const useDrivers = () => useList<Driver>('drivers', { order: { column: 'full_name' } })
export const useTrucks = () => useList<Truck>('trucks', { order: { column: 'unit_no' } })
export const useTrailers = () => useList<Trailer>('trailers', { order: { column: 'unit_no' } })
export const useClients = () => useList<Client>('clients', { order: { column: 'business_name' } })
export const useTaxRates = () => useList<TaxRate>('tax_rates', { order: { column: 'province' } })
export const useCompany = () => useList<Company>('company_settings').data?.[0]

export interface Assignment {
  status: LoadStatus
  driver_id: string | null
  truck_id: string | null
  trailer_id: string | null
}

export const assignmentOf = (load: Load): Assignment => ({
  status: load.status, driver_id: load.driver_id, truck_id: load.truck_id, trailer_id: load.trailer_id,
})

export const moveLoad = (loadId: string, next: Assignment) =>
  backend.rpc('move_load', {
    p_load_id: loadId, p_status: next.status, p_driver_id: next.driver_id, p_truck_id: next.truck_id, p_trailer_id: next.trailer_id,
  })
