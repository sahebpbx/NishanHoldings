-- Row level security, views, grants and storage
revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon;

grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to authenticated, service_role;
grant usage on all sequences in schema public to authenticated;

do $$
declare t text;
begin
  foreach t in array array['profiles','company_settings','tax_rates','trucks','trailers','drivers','clients',
    'client_contracts','vendors','vendor_purchases','loads','load_status_history','load_documents',
    'invoices','invoice_items','payments','pay_runs','pay_run_items','seed_registry']
  loop
    execute format('alter table %I enable row level security', t);
  end loop;

  -- Administrators: full access to operational tables
  foreach t in array array['trucks','trailers','drivers','clients','client_contracts','vendors',
    'vendor_purchases','loads','tax_rates']
  loop
    execute format('grant select, insert, update, delete on %I to authenticated', t);
    execute format('create policy staff_all on %I for all to authenticated using (is_staff()) with check (is_staff())', t);
  end loop;

  -- Money and audit records: no hard deletes from the app
  foreach t in array array['load_documents','invoices','invoice_items','payments','pay_runs','pay_run_items']
  loop
    execute format('grant select, insert, update on %I to authenticated', t);
    execute format('create policy staff_all on %I for all to authenticated using (is_staff()) with check (is_staff())', t);
  end loop;
end $$;

grant delete on pay_runs to authenticated;

grant select, insert, update on company_settings to authenticated;
create policy staff_all on company_settings for all to authenticated using (is_staff()) with check (is_staff());

-- History is written only by the trigger
grant select on load_status_history to authenticated;
create policy staff_read on load_status_history for select to authenticated using (is_staff());

-- Profiles are changed only by the admin-users Edge Function (service role)
grant select on profiles to authenticated;
create policy own_or_staff on profiles for select to authenticated using (id = auth.uid() or is_staff());

-- Drivers (mobile phase): read their own record and loads, nothing else
create policy driver_own on drivers for select to authenticated using (id = my_driver_id());
create policy driver_own on loads for select to authenticated using (driver_id = my_driver_id());

create view v_loads with (security_invoker = true) as
select l.*, c.business_name as client_name, d.full_name as driver_name,
       t.unit_no as truck_unit, r.unit_no as trailer_unit,
       i.invoice_id, v.invoice_number
from loads l
left join clients c on c.id = l.client_id
left join drivers d on d.id = l.driver_id
left join trucks t on t.id = l.truck_id
left join trailers r on r.id = l.trailer_id
left join invoice_items i on i.load_id = l.id and i.active
left join invoices v on v.id = i.invoice_id;

create view v_invoices with (security_invoker = true) as
select v.*, c.business_name as client_name,
       coalesce((select sum(p.amount) from payments p where p.invoice_id = v.id), 0)::numeric(12,2) as amount_paid
from invoices v join clients c on c.id = v.client_id;

create view v_pay_items with (security_invoker = true) as
select i.*, d.full_name as driver_name, l.load_number, l.actual_start, l.actual_finish,
       l.pickup_address, l.dest_address
from pay_run_items i join drivers d on d.id = i.driver_id join loads l on l.id = i.load_id;

create view v_purchases with (security_invoker = true) as
select p.*, v.name as vendor_name, t.unit_no as truck_unit, r.unit_no as trailer_unit
from vendor_purchases p join vendors v on v.id = p.vendor_id
left join trucks t on t.id = p.truck_id left join trailers r on r.id = p.trailer_id;

grant select on v_loads, v_invoices, v_pay_items, v_purchases to authenticated, service_role;

-- Private buckets. Slips have no update or delete policy, so originals are never overwritten.
insert into storage.buckets (id, name, public) values
  ('slips','slips',false), ('contracts','contracts',false), ('receipts','receipts',false), ('cheques','cheques',false)
on conflict (id) do nothing;

create policy staff_read_files on storage.objects for select to authenticated
  using (bucket_id in ('slips','contracts','receipts','cheques') and public.is_staff());
create policy staff_add_files on storage.objects for insert to authenticated
  with check (bucket_id in ('slips','contracts','receipts','cheques') and public.is_staff());
