-- Core schema
create extension if not exists btree_gist with schema extensions;
create extension if not exists pgcrypto with schema extensions;

create type app_role as enum ('super_admin', 'admin', 'driver');
create type load_status as enum ('unassigned','assigned','wip','completed','invoiced','payment_received','cancelled');
create type tax_type as enum ('GST','HST','zero_rated');

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  role app_role not null default 'driver',
  active boolean not null default false,
  created_at timestamptz not null default now()
);

create table company_settings (
  id int primary key default 1 check (id = 1),
  name text not null,
  address text, city text, province char(2) not null default 'ON', postal_code text,
  phone text, email text,
  gst_hst_number text,
  timezone text not null default 'America/Toronto',
  distance_unit text not null default 'km' check (distance_unit in ('km','mi')),
  invoice_prefix text not null default 'INV-',
  payment_terms_days int not null default 30 check (payment_terms_days >= 0)
);

create table tax_rates (
  province char(2) primary key,
  name text not null,
  tax_type tax_type not null check (tax_type <> 'zero_rated'),
  rate numeric(6,5) not null check (rate >= 0 and rate < 1)
);

create table trucks (
  id uuid primary key default gen_random_uuid(),
  unit_no text not null unique,
  plate text not null,
  make text, model text, year int check (year between 1950 and 2100),
  type text not null default 'Tri-axle dump',
  max_load_t numeric(8,2) check (max_load_t > 0),
  capacity_m3 numeric(8,2) check (capacity_m3 > 0),
  status text not null default 'active' check (status in ('active','maintenance','out_of_service')),
  insurance_expiry date,
  inspection_expiry date,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);

create table trailers (
  id uuid primary key default gen_random_uuid(),
  unit_no text not null unique,
  plate text not null,
  type text not null default 'End dump',
  max_load_t numeric(8,2) check (max_load_t > 0),
  capacity_m3 numeric(8,2) check (capacity_m3 > 0),
  status text not null default 'active' check (status in ('active','maintenance','out_of_service')),
  insurance_expiry date,
  inspection_expiry date,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);

create table drivers (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique references profiles(id) on delete set null,
  full_name text not null,
  date_of_birth date,
  address text, phone text, email text,
  emergency_name text, emergency_phone text,
  skills text[] not null default '{}',
  licence_class text,
  licence_expiry date,
  pay_type text not null default 'hourly' check (pay_type in ('hourly','distance')),
  pay_rate numeric(10,4) not null default 0 check (pay_rate >= 0),
  status text not null default 'active' check (status in ('active','on_leave','inactive')),
  archived_at timestamptz,
  created_at timestamptz not null default now()
);

create table clients (
  id uuid primary key default gen_random_uuid(),
  business_name text not null,
  corporation_id text,
  contact_name text, email text, phone text,
  address text, city text, province char(2) not null default 'ON' references tax_rates(province),
  default_price numeric(12,2) check (default_price >= 0),
  tax_setting text not null default 'standard' check (tax_setting in ('standard','zero_rated')),
  archived_at timestamptz,
  created_at timestamptz not null default now()
);

create table client_contracts (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients(id) on delete restrict,
  contract_number text not null,
  signed_date date, start_date date, end_date date,
  file_path text,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (client_id, contract_number),
  check (end_date is null or start_date is null or end_date >= start_date)
);

create table vendors (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null default 'other' check (category in ('truck_repair','trailer_repair','oil_change','supplies','other')),
  contact_name text, phone text, email text,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);

create table vendor_purchases (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references vendors(id) on delete restrict,
  category text not null check (category in ('truck_repair','trailer_repair','oil_change','supplies','other')),
  item text not null,
  quantity numeric(10,2) not null default 1 check (quantity > 0),
  unit_cost numeric(12,2) not null check (unit_cost >= 0),
  total numeric(12,2) generated always as (round(quantity * unit_cost, 2)) stored,
  purchase_date date not null default current_date,
  truck_id uuid references trucks(id) on delete restrict,
  trailer_id uuid references trailers(id) on delete restrict,
  receipt_path text,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);

create sequence load_number_seq start 1001;

create table loads (
  id uuid primary key default gen_random_uuid(),
  load_number text not null unique default ('L-' || nextval('load_number_seq')),
  client_id uuid not null references clients(id) on delete restrict,
  status load_status not null default 'unassigned',
  pickup_address text not null,
  pickup_province char(2) not null default 'ON',
  dest_address text not null,
  dest_province char(2) not null default 'ON' references tax_rates(province),
  scheduled_pickup timestamptz not null,
  scheduled_delivery timestamptz not null,
  actual_start timestamptz,
  actual_finish timestamptz,
  material text,
  weight numeric(10,2) check (weight >= 0),
  weight_unit text not null default 't' check (weight_unit in ('t','kg','m3')),
  quantity numeric(10,2) not null default 1 check (quantity > 0),
  distance numeric(10,1) check (distance >= 0),
  price numeric(12,2) not null default 0 check (price >= 0),
  tax_type tax_type,
  tax_rate numeric(6,5),
  subtotal numeric(12,2) generated always as (round(price * quantity, 2)) stored,
  tax_amount numeric(12,2) generated always as (round(round(price * quantity, 2) * coalesce(tax_rate, 0), 2)) stored,
  total numeric(12,2) generated always as (round(price * quantity, 2) + round(round(price * quantity, 2) * coalesce(tax_rate, 0), 2)) stored,
  truck_id uuid references trucks(id) on delete restrict,
  trailer_id uuid references trailers(id) on delete restrict,
  driver_id uuid references drivers(id) on delete restrict,
  slip_number text,
  notes text,
  -- Optional excess soil hauling record fields
  salt_impacted boolean,
  asphalt_impacted boolean,
  deposited_at timestamptz,
  receiver_name text,
  receiver_phone text,
  created_at timestamptz not null default now(),
  check (scheduled_delivery > scheduled_pickup),
  check (actual_finish is null or actual_start is null or actual_finish >= actual_start),
  constraint loads_driver_overlap exclude using gist
    (driver_id with =, tstzrange(scheduled_pickup, scheduled_delivery) with &&)
    where (driver_id is not null and status <> 'cancelled'),
  constraint loads_truck_overlap exclude using gist
    (truck_id with =, tstzrange(scheduled_pickup, scheduled_delivery) with &&)
    where (truck_id is not null and status <> 'cancelled'),
  constraint loads_trailer_overlap exclude using gist
    (trailer_id with =, tstzrange(scheduled_pickup, scheduled_delivery) with &&)
    where (trailer_id is not null and status <> 'cancelled')
);
create index loads_pickup_idx on loads (scheduled_pickup);
create index loads_status_idx on loads (status);
create index loads_client_idx on loads (client_id);
create index loads_driver_idx on loads (driver_id);

create table load_status_history (
  id bigint generated always as identity primary key,
  load_id uuid not null references loads(id) on delete cascade,
  from_status load_status,
  to_status load_status not null,
  changed_by uuid,
  changed_by_name text,
  changed_at timestamptz not null default now()
);
create index load_status_history_load_idx on load_status_history (load_id, changed_at);

create table load_documents (
  id uuid primary key default gen_random_uuid(),
  load_id uuid references loads(id) on delete restrict,
  kind text not null default 'slip' check (kind in ('slip','other')),
  file_path text not null unique,
  file_name text not null,
  mime_type text not null,
  raw_reading jsonb,
  confirmed_values jsonb,
  reading_source text check (reading_source in ('live','sample','manual')),
  uploaded_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index load_documents_load_idx on load_documents (load_id);

create sequence invoice_number_seq start 1001;

create table invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text not null unique,
  client_id uuid not null references clients(id) on delete restrict,
  period_start date not null,
  period_end date not null,
  issue_date date not null default current_date,
  due_date date not null,
  subtotal numeric(12,2) not null default 0,
  tax_total numeric(12,2) not null default 0,
  total numeric(12,2) not null default 0,
  status text not null default 'issued' check (status in ('issued','paid','void')),
  voided_at timestamptz,
  void_reason text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index invoices_client_idx on invoices (client_id);
create index invoices_status_idx on invoices (status);
create index invoices_date_idx on invoices (issue_date);

create table invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references invoices(id) on delete cascade,
  load_id uuid not null references loads(id) on delete restrict,
  description text not null,
  quantity numeric(10,2) not null,
  unit_price numeric(12,2) not null,
  amount numeric(12,2) not null,
  tax_type tax_type,
  tax_rate numeric(6,5) not null,
  tax_amount numeric(12,2) not null,
  total numeric(12,2) not null,
  active boolean not null default true
);
create unique index invoice_items_one_active on invoice_items (load_id) where active;
create index invoice_items_invoice_idx on invoice_items (invoice_id);

create table payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references invoices(id) on delete restrict,
  cheque_number text not null,
  payment_date date not null,
  amount numeric(12,2) not null check (amount > 0),
  cheque_path text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  unique (invoice_id, cheque_number)
);

create sequence pay_run_number_seq start 101;

create table pay_runs (
  id uuid primary key default gen_random_uuid(),
  run_number text not null unique default ('PR-' || nextval('pay_run_number_seq')),
  period_start date not null,
  period_end date not null,
  status text not null default 'draft' check (status in ('draft','approved')),
  total numeric(12,2) not null default 0,
  approved_by uuid,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  check (period_end >= period_start)
);

create table pay_run_items (
  id uuid primary key default gen_random_uuid(),
  pay_run_id uuid not null references pay_runs(id) on delete cascade,
  driver_id uuid not null references drivers(id) on delete restrict,
  load_id uuid not null references loads(id) on delete restrict,
  pay_type text not null check (pay_type in ('hourly','distance')),
  units numeric(10,2) not null,
  rate numeric(10,4) not null,
  amount numeric(12,2) not null
);
create unique index pay_run_items_one_per_load on pay_run_items (load_id);
create index pay_run_items_run_idx on pay_run_items (pay_run_id);

-- Records created by the seed script, so a re-run deletes only its own data
create table seed_registry (
  table_name text not null,
  record_id text not null,
  primary key (table_name, record_id)
);

-- Reference data. Editable in Settings; verify rates before relying on them.
insert into tax_rates (province, name, tax_type, rate) values
  ('AB','Alberta','GST',0.05), ('BC','British Columbia','GST',0.05), ('MB','Manitoba','GST',0.05),
  ('NB','New Brunswick','HST',0.15), ('NL','Newfoundland and Labrador','HST',0.15), ('NS','Nova Scotia','HST',0.14),
  ('NT','Northwest Territories','GST',0.05), ('NU','Nunavut','GST',0.05), ('ON','Ontario','HST',0.13),
  ('PE','Prince Edward Island','HST',0.15), ('QC','Quebec','GST',0.05), ('SK','Saskatchewan','GST',0.05),
  ('YT','Yukon','GST',0.05)
on conflict (province) do nothing;

insert into company_settings (id, name, province) values (1, 'Your Company Name', 'ON')
on conflict (id) do nothing;
