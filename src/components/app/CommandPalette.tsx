import { Building2, Package, User } from 'lucide-react'
import { useNavigate } from 'react-router'
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { useClients, useDrivers, useLoads } from '@/features/loads/data'
import { STATUS } from './status'

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const navigate = useNavigate()
  const loads = useLoads({ order: { column: 'load_number', ascending: false } }, open)
  const clients = useClients()
  const drivers = useDrivers()
  const go = (path: string) => {
    onOpenChange(false)
    navigate(path)
  }
  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} title="Search" description="Jump to a load, client or driver">
      <Command>
        <CommandInput placeholder="Type a load number, client or driver…" />
        <CommandList>
          <CommandEmpty>No matches.</CommandEmpty>
          <CommandGroup heading="Clients">
            {clients.data?.map((c) => (
              <CommandItem key={c.id} value={c.business_name} onSelect={() => go(`/clients/${c.id}`)}><Building2 />{c.business_name}</CommandItem>
            ))}
          </CommandGroup>
          <CommandGroup heading="Drivers">
            {drivers.data?.map((d) => (
              <CommandItem key={d.id} value={d.full_name} onSelect={() => go(`/drivers/${d.id}`)}><User />{d.full_name}</CommandItem>
            ))}
          </CommandGroup>
          <CommandGroup heading="Loads">
            {loads.data?.map((l) => (
              <CommandItem key={l.id} value={`${l.load_number} ${l.client_name} ${l.slip_number ?? ''}`} onSelect={() => go(`/loads/${l.id}`)}>
                <Package />
                <span className="font-medium">{l.load_number}</span>
                <span className="text-muted-foreground truncate">{l.client_name}</span>
                <span className="text-muted-foreground ml-auto text-xs">{STATUS[l.status].label}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </Command>
    </CommandDialog>
  )
}
