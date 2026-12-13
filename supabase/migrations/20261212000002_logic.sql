-- Business rules. A call with no auth.uid() is a trusted server context (seed, service key);
-- anonymous web requests have no table or function grants at all.

create function is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and active and role in ('super_admin','admin'))
$$;

create function is_super_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and active and role = 'super_admin')
$$;

create function my_driver_id() returns uuid
language sql stable security definer set search_path = public as $$
  select d.id from drivers d join profiles p on p.id = d.profile_id
  where p.id = auth.uid() and p.active
$$;

create function assert_staff() returns void language plpgsql as $$
begin
  if auth.uid() is not null and not is_staff() then
    raise exception 'Only an administrator can do this' using errcode = '42501';
  end if;
end $$;

-- New logins get no access until a super admin activates them
create function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', ''));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

create function protect_last_super_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.role = 'super_admin' and old.active
     and (tg_op = 'DELETE' or new.role <> 'super_admin' or not new.active) then
    perform 1 from profiles where role = 'super_admin' and active for update;
    if not exists (select 1 from profiles where role = 'super_admin' and active and id <> old.id) then
      raise exception 'The last super admin cannot be removed, demoted or deactivated';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger protect_last_super_admin before update or delete on profiles
  for each row execute function protect_last_super_admin();

create function loads_before_write() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  c clients%rowtype;
  r tax_rates%rowtype;
  ok boolean;
  locked constant load_status[] := array['invoiced','payment_received']::load_status[];
begin
  -- Tax is copied onto the load, so later rate changes never alter history
  if tg_op = 'INSERT' and new.tax_rate is null
     or tg_op = 'UPDATE' and old.status <> all(locked)
        and (new.dest_province <> old.dest_province or new.client_id <> old.client_id) then
    select * into c from clients where id = new.client_id;
    if c.tax_setting = 'zero_rated' then
      new.tax_type := 'zero_rated'; new.tax_rate := 0;
    else
      select * into r from tax_rates where province = new.dest_province;
      new.tax_type := r.tax_type; new.tax_rate := r.rate;
    end if;
  end if;

  -- Driver plus truck moves a load to assigned, and losing either moves it back
  if tg_op = 'INSERT' or new.status = old.status then
    if new.status = 'unassigned' and new.driver_id is not null and new.truck_id is not null then
      new.status := 'assigned';
    elsif new.status = 'assigned' and (new.driver_id is null or new.truck_id is null) then
      new.status := 'unassigned';
    end if;
  end if;

  if new.status in ('assigned','wip','completed') and (new.driver_id is null or new.truck_id is null) then
    raise exception 'A driver and a truck are required for status %', new.status;
  end if;

  if tg_op = 'INSERT' then
    if auth.uid() is not null and new.status not in ('unassigned','assigned') then
      raise exception 'A new load must start as unassigned or assigned';
    end if;
    return new;
  end if;

  if old.status = any(locked) and new.status = any(locked || array['completed']::load_status[]) then
    if (new.client_id, new.price, new.quantity, new.tax_rate, new.dest_province, new.driver_id)
       is distinct from (old.client_id, old.price, old.quantity, old.tax_rate, old.dest_province, old.driver_id) then
      raise exception 'Void the invoice before changing an invoiced load';
    end if;
  end if;

  if new.status <> old.status then
    ok := case old.status
      when 'unassigned' then new.status in ('assigned','cancelled')
      when 'assigned' then new.status in ('unassigned','wip','cancelled')
      when 'wip' then new.status in ('assigned','completed','cancelled')
      when 'completed' then new.status in ('wip','invoiced')
      when 'invoiced' then new.status in ('completed','payment_received')
      when 'payment_received' then false
      when 'cancelled' then new.status = 'unassigned'
    end;
    if not ok then
      raise exception 'A load cannot move from % to %', old.status, new.status;
    end if;
    if new.status = 'invoiced'
       and not exists (select 1 from invoice_items where load_id = new.id and active) then
      raise exception 'A load is marked invoiced only by generating an invoice';
    end if;
    if old.status = 'invoiced' and new.status = 'completed'
       and exists (select 1 from invoice_items where load_id = new.id and active) then
      raise exception 'Void the invoice before moving this load back';
    end if;
    if new.status = 'payment_received' and not exists (
         select 1 from invoice_items i join invoices v on v.id = i.invoice_id
         where i.load_id = new.id and i.active and v.status = 'paid') then
      raise exception 'A load is marked paid only by recording a payment';
    end if;

    if new.status = 'wip' then
      new.actual_start := coalesce(new.actual_start, now());
      new.actual_finish := null;
    elsif new.status = 'completed' then
      new.actual_start := coalesce(new.actual_start, now());
      new.actual_finish := coalesce(new.actual_finish, greatest(now(), new.actual_start));
    elsif new.status in ('unassigned','assigned') then
      new.actual_start := null;
      new.actual_finish := null;
    end if;
  end if;
  return new;
end $$;
create trigger loads_before_write before insert or update on loads
  for each row execute function loads_before_write();

create function loads_log_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- The seed writes its own backdated history
  if auth.uid() is null and tg_op = 'INSERT' then return new; end if;
  if tg_op = 'UPDATE' and new.status = old.status then return new; end if;
  insert into load_status_history (load_id, from_status, to_status, changed_by, changed_by_name)
  values (new.id, case when tg_op = 'UPDATE' then old.status end, new.status, auth.uid(),
          coalesce((select full_name from profiles where id = auth.uid()), 'System'));
  return new;
end $$;
create trigger loads_log_status after insert or update on loads
  for each row execute function loads_log_status();

-- One call for drag and drop, dropdowns and Undo: sets status and resources together
create function move_load(p_load_id uuid, p_status load_status, p_driver_id uuid, p_truck_id uuid, p_trailer_id uuid)
returns jsonb language plpgsql set search_path = public as $$
declare result loads%rowtype;
begin
  perform assert_staff();
  update loads set status = p_status, driver_id = p_driver_id, truck_id = p_truck_id, trailer_id = p_trailer_id
  where id = p_load_id returning * into result;
  if not found then raise exception 'Load not found'; end if;
  return to_jsonb(result);
end $$;

create function create_invoice(p_client_id uuid, p_period_start date, p_period_end date, p_load_ids uuid[], p_issue_date date default current_date)
returns jsonb language plpgsql set search_path = public as $$
declare
  inv invoices%rowtype;
  s company_settings%rowtype;
  n int;
begin
  perform assert_staff();
  if coalesce(cardinality(p_load_ids), 0) = 0 then raise exception 'Select at least one load'; end if;
  perform 1 from loads where id = any(p_load_ids) for update;
  select count(*) into n from loads
   where id = any(p_load_ids) and client_id = p_client_id and status = 'completed';
  if n <> cardinality(p_load_ids) then
    raise exception 'Every load must be completed, belong to this client and not already be invoiced';
  end if;
  select * into s from company_settings where id = 1;
  insert into invoices (invoice_number, client_id, period_start, period_end, issue_date, due_date)
  values (s.invoice_prefix || nextval('invoice_number_seq'), p_client_id, p_period_start, p_period_end,
          p_issue_date, p_issue_date + s.payment_terms_days)
  returning * into inv;

  insert into invoice_items (invoice_id, load_id, description, quantity, unit_price, amount, tax_type, tax_rate, tax_amount, total)
  select inv.id, l.id,
         concat_ws(' · ', l.load_number, to_char(l.scheduled_pickup at time zone s.timezone, 'YYYY-MM-DD'),
                   l.material, l.pickup_address || ' → ' || l.dest_address,
                   case when l.slip_number is not null then 'Slip ' || l.slip_number end),
         l.quantity, l.price, l.subtotal, l.tax_type, l.tax_rate, l.tax_amount, l.total
  from loads l where l.id = any(p_load_ids) order by l.scheduled_pickup;

  update invoices set (subtotal, tax_total, total) =
    (select sum(amount), sum(tax_amount), sum(total) from invoice_items where invoice_id = inv.id)
  where id = inv.id returning * into inv;

  update loads set status = 'invoiced' where id = any(p_load_ids);
  return to_jsonb(inv);
end $$;

create function void_invoice(p_invoice_id uuid, p_reason text)
returns jsonb language plpgsql set search_path = public as $$
declare inv invoices%rowtype;
begin
  perform assert_staff();
  select * into inv from invoices where id = p_invoice_id for update;
  if not found then raise exception 'Invoice not found'; end if;
  if inv.status = 'void' then raise exception 'This invoice is already void'; end if;
  if exists (select 1 from payments where invoice_id = p_invoice_id) then
    raise exception 'An invoice with a recorded payment cannot be voided';
  end if;
  update invoice_items set active = false where invoice_id = p_invoice_id;
  update loads set status = 'completed'
   where id in (select load_id from invoice_items where invoice_id = p_invoice_id) and status = 'invoiced';
  update invoices set status = 'void', voided_at = now(), void_reason = p_reason
   where id = p_invoice_id returning * into inv;
  return to_jsonb(inv);
end $$;

create function record_payment(p_invoice_id uuid, p_cheque_number text, p_payment_date date, p_amount numeric, p_cheque_path text default null)
returns jsonb language plpgsql set search_path = public as $$
declare
  inv invoices%rowtype;
  paid numeric(12,2);
begin
  perform assert_staff();
  select * into inv from invoices where id = p_invoice_id for update;
  if not found then raise exception 'Invoice not found'; end if;
  if inv.status <> 'issued' then raise exception 'This invoice is not awaiting payment'; end if;
  select coalesce(sum(amount), 0) into paid from payments where invoice_id = p_invoice_id;
  if p_amount > inv.total - paid then
    raise exception 'The amount is more than the balance of %', inv.total - paid;
  end if;
  insert into payments (invoice_id, cheque_number, payment_date, amount, cheque_path)
  values (p_invoice_id, p_cheque_number, p_payment_date, p_amount, p_cheque_path);
  if paid + p_amount >= inv.total then
    update invoices set status = 'paid' where id = p_invoice_id returning * into inv;
    update loads set status = 'payment_received'
     where id in (select load_id from invoice_items where invoice_id = p_invoice_id and active);
  end if;
  return to_jsonb(inv);
end $$;

create function create_pay_run(p_period_start date, p_period_end date, p_driver_ids uuid[] default null)
returns jsonb language plpgsql set search_path = public as $$
declare
  run pay_runs%rowtype;
  tz text;
begin
  perform assert_staff();
  select timezone into tz from company_settings where id = 1;
  insert into pay_runs (period_start, period_end) values (p_period_start, p_period_end) returning * into run;

  insert into pay_run_items (pay_run_id, driver_id, load_id, pay_type, units, rate, amount)
  select run.id, d.id, l.id, d.pay_type, u.units, d.pay_rate, round(u.units * d.pay_rate, 2)
  from loads l
  join drivers d on d.id = l.driver_id
  cross join lateral (select case d.pay_type
      when 'hourly' then round((extract(epoch from (l.actual_finish - l.actual_start)) / 3600)::numeric, 2)
      else l.distance end as units) u
  where l.status in ('completed','invoiced','payment_received')
    and (l.actual_finish at time zone tz)::date between p_period_start and p_period_end
    and (p_driver_ids is null or d.id = any(p_driver_ids))
    and u.units > 0
    and not exists (select 1 from pay_run_items i where i.load_id = l.id);

  if not found then
    raise exception 'No unpaid completed loads with hours or distance in this date range';
  end if;
  update pay_runs set total = (select sum(amount) from pay_run_items where pay_run_id = run.id)
   where id = run.id returning * into run;
  return to_jsonb(run);
end $$;

create function approve_pay_run(p_pay_run_id uuid)
returns jsonb language plpgsql set search_path = public as $$
declare run pay_runs%rowtype;
begin
  perform assert_staff();
  update pay_runs set status = 'approved', approved_by = auth.uid(), approved_at = now()
   where id = p_pay_run_id and status = 'draft' returning * into run;
  if not found then raise exception 'Only a draft pay run can be approved'; end if;
  return to_jsonb(run);
end $$;

create function protect_approved_pay_run() returns trigger language plpgsql as $$
begin
  if old.status = 'approved' and auth.uid() is not null then
    raise exception 'An approved pay run cannot be changed or deleted';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger protect_approved_pay_run before update or delete on pay_runs
  for each row execute function protect_approved_pay_run();
