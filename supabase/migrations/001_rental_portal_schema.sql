-- 001_rental_portal_schema.sql
-- Idempotent PostgreSQL schema and strict Row-Level Security (RLS) for RentCue

-- ============================================================================
-- 1. Tables
-- ============================================================================

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null,
  email text unique not null,
  phone text,
  role text not null default 'rentee' check (role in ('admin', 'rentee')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.units (
  id uuid primary key default gen_random_uuid(),
  unit_code text unique not null,
  rentee_id uuid references public.profiles (id) on delete set null,
  base_monthly_rent numeric(10, 2) not null default 0,
  default_kwh_rate numeric(10, 4) not null default 12.50,
  last_electric_reading numeric(12, 2) not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.unit_recurring_charges (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.units (id) on delete cascade,
  label text not null,
  amount numeric(10, 2) not null,
  is_active boolean not null default true
);

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text unique not null,
  unit_id uuid not null references public.units (id) on delete restrict,
  rentee_id uuid not null references public.profiles (id) on delete restrict,
  billing_period_start date not null,
  billing_period_end date not null,
  due_date date not null,
  total_amount numeric(10, 2) not null default 0,
  amount_paid numeric(10, 2) not null default 0,
  status text not null default 'unpaid' check (status in ('draft', 'unpaid', 'partial', 'paid', 'overdue')),
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  item_type text not null check (item_type in ('base_rent', 'electricity', 'recurring', 'custom')),
  description text not null,
  prev_reading numeric(12, 2),
  curr_reading numeric(12, 2),
  consumption numeric(12, 2) generated always as (curr_reading - prev_reading) stored,
  unit_rate numeric(10, 4),
  amount numeric(10, 2) not null
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  rentee_id uuid not null references public.profiles (id) on delete restrict,
  amount numeric(10, 2) not null,
  payment_method text not null,
  reference_no text,
  paid_at timestamptz not null default now()
);

-- ============================================================================
-- 2. Indexes
-- ============================================================================

create index if not exists idx_profiles_role
  on public.profiles (role);

create index if not exists idx_units_rentee_id
  on public.units (rentee_id);

create index if not exists idx_unit_recurring_charges_unit_id
  on public.unit_recurring_charges (unit_id);

create index if not exists idx_invoices_unit_id
  on public.invoices (unit_id);

create index if not exists idx_invoices_rentee_id
  on public.invoices (rentee_id);

create index if not exists idx_invoices_status
  on public.invoices (status);

create index if not exists idx_invoice_items_invoice_id
  on public.invoice_items (invoice_id);

create index if not exists idx_payments_invoice_id
  on public.payments (invoice_id);

create index if not exists idx_payments_rentee_id
  on public.payments (rentee_id);

-- ============================================================================
-- 3. Schema & Table Grants (Required for Supabase Data API access)
-- ============================================================================

grant usage on schema public to authenticated, service_role;

revoke all on table
  public.profiles,
  public.units,
  public.unit_recurring_charges,
  public.invoices,
  public.invoice_items,
  public.payments
from public, anon;

grant select, insert, update, delete on table
  public.profiles,
  public.units,
  public.unit_recurring_charges,
  public.invoices,
  public.invoice_items,
  public.payments
to authenticated, service_role;

-- ============================================================================
-- 4. Security Helper Function
-- ============================================================================

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'
      and is_active = true
  );
$$;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;

-- ============================================================================
-- 5. Enable Row-Level Security (RLS)
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.units enable row level security;
alter table public.unit_recurring_charges enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;
alter table public.payments enable row level security;

-- ============================================================================
-- 6. RLS Policies
-- ============================================================================

-- profiles -------------------------------------------------------------------
drop policy if exists "Admins have full access to profiles" on public.profiles;
create policy "Admins have full access to profiles"
  on public.profiles
  for all
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists "Rentees can view their own profile" on public.profiles;
create policy "Rentees can view their own profile"
  on public.profiles
  for select
  to authenticated
  using (id = (select auth.uid()));

-- units ----------------------------------------------------------------------
drop policy if exists "Admins have full access to units" on public.units;
create policy "Admins have full access to units"
  on public.units
  for all
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists "Rentees can view their assigned unit" on public.units;
create policy "Rentees can view their assigned unit"
  on public.units
  for select
  to authenticated
  using (rentee_id = (select auth.uid()));

-- unit_recurring_charges -----------------------------------------------------
drop policy if exists "Admins have full access to unit recurring charges" on public.unit_recurring_charges;
create policy "Admins have full access to unit recurring charges"
  on public.unit_recurring_charges
  for all
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists "Rentees can view recurring charges for their assigned unit" on public.unit_recurring_charges;
create policy "Rentees can view recurring charges for their assigned unit"
  on public.unit_recurring_charges
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.units u
      where u.id = unit_recurring_charges.unit_id
        and u.rentee_id = (select auth.uid())
    )
  );

-- invoices -------------------------------------------------------------------
drop policy if exists "Admins have full access to invoices" on public.invoices;
create policy "Admins have full access to invoices"
  on public.invoices
  for all
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists "Rentees can view their own non-draft invoices" on public.invoices;
create policy "Rentees can view their own non-draft invoices"
  on public.invoices
  for select
  to authenticated
  using (
    rentee_id = (select auth.uid())
    and status <> 'draft'
  );

-- invoice_items --------------------------------------------------------------
drop policy if exists "Admins have full access to invoice items" on public.invoice_items;
create policy "Admins have full access to invoice items"
  on public.invoice_items
  for all
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists "Rentees can view items for their own non-draft invoices" on public.invoice_items;
create policy "Rentees can view items for their own non-draft invoices"
  on public.invoice_items
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.invoices i
      where i.id = invoice_items.invoice_id
        and i.rentee_id = (select auth.uid())
        and i.status <> 'draft'
    )
  );

-- payments -------------------------------------------------------------------
drop policy if exists "Admins have full access to payments" on public.payments;
create policy "Admins have full access to payments"
  on public.payments
  for all
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists "Rentees can view their own payments" on public.payments;
create policy "Rentees can view their own payments"
  on public.payments
  for select
  to authenticated
  using (
    rentee_id = (select auth.uid())
    and exists (
      select 1
      from public.invoices i
      where i.id = payments.invoice_id
        and i.rentee_id = (select auth.uid())
        and i.status <> 'draft'
    )
  );
