-- 012_multi_owner_roles.sql
-- Refactors RentCue from single-landlord ('admin', 'rentee') into a 3-role
-- multi-owner platform ('admin', 'owner', 'tenant') with owner_id scoping,
-- owner approval workflow, Super Admin platform tables, and strict RLS.
--
-- POST-MIGRATION STEP:
-- Existing 'admin' accounts are migrated to 'owner' so existing portfolios
-- remain intact. After running this migration, promote one dedicated account
-- to Super Admin:
--
--   UPDATE public.profiles
--   SET role = 'admin', status = 'active', is_active = true
--   WHERE email = 'superadmin@yourdomain.com';

begin;

-- ============================================================================
-- 1. Update public.profiles for 3-role multi-owner architecture
-- ============================================================================

-- Drop any existing CHECK constraint on public.profiles.role
do $$
declare
  c_name text;
begin
  for c_name in
    select conname
    from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%role%'
  loop
    execute format('alter table public.profiles drop constraint if exists %I', c_name);
  end loop;
end $$;

-- Migrate legacy roles cleanly:
--   'admin'  -> 'owner'
--   'rentee' -> 'tenant'
update public.profiles
set role = 'owner'
where role = 'admin';

update public.profiles
set role = 'tenant'
where role = 'rentee';

alter table public.profiles
  alter column role set default 'tenant';

alter table public.profiles
  add constraint profiles_role_check
  check (role in ('admin', 'owner', 'tenant'));

-- Add lifecycle status, business_name, owner_id, and approval audit columns
alter table public.profiles
  add column if not exists status text not null default 'active',
  add column if not exists business_name text,
  add column if not exists owner_id uuid references public.profiles (id) on delete set null,
  add column if not exists approved_at timestamptz,
  add column if not exists approved_by uuid references public.profiles (id) on delete set null;

-- Add CHECK constraint on status
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_status_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_status_check
      check (status in ('pending', 'active', 'suspended', 'rejected'));
  end if;
end $$;

-- Preserve previously disabled accounts as 'suspended'
update public.profiles
set status = 'suspended'
where is_active = false
  and status = 'active';

-- ============================================================================
-- 2. Add owner_id to scoped operational tables & backfill existing data
-- ============================================================================

alter table public.units
  add column if not exists owner_id uuid references public.profiles (id) on delete cascade;

alter table public.utility_rates
  add column if not exists owner_id uuid references public.profiles (id) on delete cascade;

alter table public.invoices
  add column if not exists owner_id uuid references public.profiles (id) on delete cascade;

alter table public.payments
  add column if not exists owner_id uuid references public.profiles (id) on delete cascade;

-- Backfill existing rows with the first migrated owner profile ID
do $$
declare
  first_owner_id uuid;
begin
  select id
  into first_owner_id
  from public.profiles
  where role = 'owner'
  order by created_at asc, id asc
  limit 1;

  if first_owner_id is not null then
    update public.units
    set owner_id = first_owner_id
    where owner_id is null;

    update public.utility_rates
    set owner_id = first_owner_id
    where owner_id is null;

    update public.invoices
    set owner_id = coalesce(
      (select u.owner_id from public.units u where u.id = invoices.unit_id),
      first_owner_id
    )
    where owner_id is null;

    update public.payments
    set owner_id = coalesce(
      (select i.owner_id from public.invoices i where i.id = payments.invoice_id),
      first_owner_id
    )
    where owner_id is null;

    update public.profiles
    set owner_id = first_owner_id
    where role = 'tenant'
      and owner_id is null;
  end if;
end $$;

-- Enforce NOT NULL on units.owner_id, utility_rates.owner_id, invoices.owner_id
alter table public.units
  alter column owner_id set not null;

alter table public.utility_rates
  alter column owner_id set not null;

alter table public.invoices
  alter column owner_id set not null;

-- Update unique constraints to be scoped per owner
alter table public.utility_rates
  drop constraint if exists utility_rates_billing_month_unique;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'utility_rates_owner_billing_month_unique'
      and conrelid = 'public.utility_rates'::regclass
  ) then
    alter table public.utility_rates
      add constraint utility_rates_owner_billing_month_unique
      unique (owner_id, billing_month);
  end if;
end $$;

alter table public.units
  drop constraint if exists units_unit_code_key;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'units_owner_unit_code_unique'
      and conrelid = 'public.units'::regclass
  ) then
    alter table public.units
      add constraint units_owner_unit_code_unique
      unique (owner_id, unit_code);
  end if;
end $$;

-- Indexes for multi-owner RLS and FK performance
create index if not exists idx_profiles_status
  on public.profiles (status);

create index if not exists idx_profiles_owner_id
  on public.profiles (owner_id);

create index if not exists idx_units_owner_id
  on public.units (owner_id);

create index if not exists idx_utility_rates_owner_id
  on public.utility_rates (owner_id);

create index if not exists idx_invoices_owner_id
  on public.invoices (owner_id);

create index if not exists idx_payments_owner_id
  on public.payments (owner_id);

-- ============================================================================
-- 3. Platform Tables for Super Admin (audit_logs, system_settings)
-- ============================================================================

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  target_type text not null,
  target_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_created_at_desc
  on public.audit_logs (created_at desc);

create index if not exists idx_audit_logs_actor_id
  on public.audit_logs (actor_id);

create table if not exists public.system_settings (
  id int primary key default 1 check (id = 1),
  maintenance_mode boolean not null default false,
  registrations_open boolean not null default true,
  maintenance_message text,
  updated_at timestamptz not null default now()
);

insert into public.system_settings (id, maintenance_mode, registrations_open, maintenance_message)
values (
  1,
  false,
  true,
  'RentCue is currently undergoing scheduled maintenance. Please check back shortly.'
)
on conflict (id) do nothing;

-- Explicit Data API grants
revoke all on table public.audit_logs from public, anon;
grant select, insert, update, delete on table public.audit_logs
  to authenticated, service_role;

revoke all on table public.system_settings from public;
grant select on table public.system_settings to anon, authenticated, service_role;
grant insert, update, delete on table public.system_settings to authenticated, service_role;

alter table public.audit_logs enable row level security;
alter table public.system_settings enable row level security;

-- ============================================================================
-- 4. Security Helper Functions (Non-recursive SECURITY DEFINER)
-- ============================================================================

create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select role
  from public.profiles
  where id = (select auth.uid())
  limit 1;
$$;

create or replace function public.current_user_status()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select status
  from public.profiles
  where id = (select auth.uid())
  limit 1;
$$;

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
      and status = 'active'
  );
$$;

revoke all on function public.current_user_role() from public, anon;
grant execute on function public.current_user_role() to authenticated, service_role;

revoke all on function public.current_user_status() from public, anon;
grant execute on function public.current_user_status() to authenticated, service_role;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;

-- Update profile mutation guard trigger for 3-role security
create or replace function public.guard_rentee_profile_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_role text;
  actor_status text;
begin
  -- Allow service_role, database migrations/owner, and active super admins full updates
  if current_user in ('postgres', 'supabase_admin', 'service_role')
     or current_setting('request.jwt.claim.role', true) = 'service_role' then
    return new;
  end if;

  actor_role := public.current_user_role();
  actor_status := public.current_user_status();

  if actor_role = 'admin' and actor_status = 'active' then
    return new;
  end if;

  -- Active owners updating their own profile may only edit full_name, business_name, phone
  if actor_role = 'owner' and actor_status = 'active' and old.id = (select auth.uid()) then
    if new.id is distinct from old.id
       or new.role is distinct from old.role
       or new.status is distinct from old.status
       or new.is_active is distinct from old.is_active
       or new.email is distinct from old.email
       or new.owner_id is distinct from old.owner_id
       or new.approved_at is distinct from old.approved_at
       or new.approved_by is distinct from old.approved_by
       or new.passcode_hash is distinct from old.passcode_hash
       or new.created_at is distinct from old.created_at then
      raise exception 'Permission denied: cannot modify protected profile fields.'
        using errcode = '42501';
    end if;
    return new;
  end if;

  -- Active owners updating their own tenant profiles may not escalate role/ownership/approval
  if actor_role = 'owner' and actor_status = 'active'
     and old.role = 'tenant' and old.owner_id = (select auth.uid()) then
    if new.id is distinct from old.id
       or new.role is distinct from old.role
       or new.owner_id is distinct from old.owner_id
       or new.approved_at is distinct from old.approved_at
       or new.approved_by is distinct from old.approved_by
       or new.created_at is distinct from old.created_at then
      raise exception 'Permission denied: cannot modify protected tenant profile fields.'
        using errcode = '42501';
    end if;
    return new;
  end if;

  -- Tenants (and any other non-admin) may ONLY update their own phone column
  if new.id is distinct from old.id
     or new.role is distinct from old.role
     or new.status is distinct from old.status
     or new.is_active is distinct from old.is_active
     or new.email is distinct from old.email
     or new.full_name is distinct from old.full_name
     or new.business_name is distinct from old.business_name
     or new.owner_id is distinct from old.owner_id
     or new.approved_at is distinct from old.approved_at
     or new.approved_by is distinct from old.approved_by
     or new.passcode_hash is distinct from old.passcode_hash
     or new.created_at is distinct from old.created_at then
    raise exception 'Permission denied: only the phone number field can be updated.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

-- ============================================================================
-- 5. Replace Row-Level Security (RLS) Policies for 3-Role Multi-Owner Platform
-- ============================================================================

-- profiles -------------------------------------------------------------------
drop policy if exists "Admins have full access to profiles" on public.profiles;
drop policy if exists "Rentees can view their own profile" on public.profiles;
drop policy if exists "Users can update their own profile" on public.profiles;
drop policy if exists "Users can view their own profile" on public.profiles;
drop policy if exists "Admins can view all profiles" on public.profiles;
drop policy if exists "Admins can update profiles" on public.profiles;
drop policy if exists "Owners can manage their own tenant profiles" on public.profiles;

create policy "Users can view their own profile"
  on public.profiles
  for select
  to authenticated
  using (id = (select auth.uid()));

create policy "Users can update their own profile"
  on public.profiles
  for update
  to authenticated
  using (id = (select auth.uid()) and (select public.current_user_status()) = 'active')
  with check (id = (select auth.uid()) and (select public.current_user_status()) = 'active');

create policy "Admins can view all profiles"
  on public.profiles
  for select
  to authenticated
  using (
    (select public.current_user_role()) = 'admin'
    and (select public.current_user_status()) = 'active'
  );

create policy "Admins can update profiles"
  on public.profiles
  for update
  to authenticated
  using (
    (select public.current_user_role()) = 'admin'
    and (select public.current_user_status()) = 'active'
  )
  with check (
    (select public.current_user_role()) = 'admin'
    and (select public.current_user_status()) = 'active'
  );

create policy "Owners can manage their own tenant profiles"
  on public.profiles
  for all
  to authenticated
  using (
    (select public.current_user_role()) = 'owner'
    and (select public.current_user_status()) = 'active'
    and role = 'tenant'
    and owner_id = (select auth.uid())
  )
  with check (
    (select public.current_user_role()) = 'owner'
    and (select public.current_user_status()) = 'active'
    and role = 'tenant'
    and owner_id = (select auth.uid())
  );

-- units ----------------------------------------------------------------------
drop policy if exists "Admins have full access to units" on public.units;
drop policy if exists "Rentees can view their assigned unit" on public.units;
drop policy if exists "Admins can view all units" on public.units;
drop policy if exists "Owners have full access to own units" on public.units;
drop policy if exists "Tenants can view their assigned unit" on public.units;

create policy "Admins can view all units"
  on public.units
  for select
  to authenticated
  using (
    (select public.current_user_role()) = 'admin'
    and (select public.current_user_status()) = 'active'
  );

create policy "Owners have full access to own units"
  on public.units
  for all
  to authenticated
  using (
    (select public.current_user_role()) = 'owner'
    and (select public.current_user_status()) = 'active'
    and owner_id = (select auth.uid())
  )
  with check (
    (select public.current_user_role()) = 'owner'
    and (select public.current_user_status()) = 'active'
    and owner_id = (select auth.uid())
  );

create policy "Tenants can view their assigned unit"
  on public.units
  for select
  to authenticated
  using (
    (select public.current_user_role()) = 'tenant'
    and (select public.current_user_status()) = 'active'
    and rentee_id = (select auth.uid())
  );

-- unit_recurring_charges -----------------------------------------------------
drop policy if exists "Admins have full access to unit recurring charges" on public.unit_recurring_charges;
drop policy if exists "Rentees can view recurring charges for their assigned unit" on public.unit_recurring_charges;
drop policy if exists "Admins can view all unit recurring charges" on public.unit_recurring_charges;
drop policy if exists "Owners have full access to own unit recurring charges" on public.unit_recurring_charges;
drop policy if exists "Tenants can view recurring charges for their assigned unit" on public.unit_recurring_charges;

create policy "Admins can view all unit recurring charges"
  on public.unit_recurring_charges
  for select
  to authenticated
  using (
    (select public.current_user_role()) = 'admin'
    and (select public.current_user_status()) = 'active'
  );

create policy "Owners have full access to own unit recurring charges"
  on public.unit_recurring_charges
  for all
  to authenticated
  using (
    (select public.current_user_role()) = 'owner'
    and (select public.current_user_status()) = 'active'
    and exists (
      select 1
      from public.units u
      where u.id = unit_recurring_charges.unit_id
        and u.owner_id = (select auth.uid())
    )
  )
  with check (
    (select public.current_user_role()) = 'owner'
    and (select public.current_user_status()) = 'active'
    and exists (
      select 1
      from public.units u
      where u.id = unit_recurring_charges.unit_id
        and u.owner_id = (select auth.uid())
    )
  );

create policy "Tenants can view recurring charges for their assigned unit"
  on public.unit_recurring_charges
  for select
  to authenticated
  using (
    (select public.current_user_role()) = 'tenant'
    and (select public.current_user_status()) = 'active'
    and exists (
      select 1
      from public.units u
      where u.id = unit_recurring_charges.unit_id
        and u.rentee_id = (select auth.uid())
    )
  );

-- utility_rates --------------------------------------------------------------
drop policy if exists "Admins have full access to utility rates" on public.utility_rates;
drop policy if exists "Authenticated users can view utility rates" on public.utility_rates;
drop policy if exists "Admins can view all utility rates" on public.utility_rates;
drop policy if exists "Owners have full access to own utility rates" on public.utility_rates;
drop policy if exists "Tenants can view their owner utility rates" on public.utility_rates;

create policy "Admins can view all utility rates"
  on public.utility_rates
  for select
  to authenticated
  using (
    (select public.current_user_role()) = 'admin'
    and (select public.current_user_status()) = 'active'
  );

create policy "Owners have full access to own utility rates"
  on public.utility_rates
  for all
  to authenticated
  using (
    (select public.current_user_role()) = 'owner'
    and (select public.current_user_status()) = 'active'
    and owner_id = (select auth.uid())
  )
  with check (
    (select public.current_user_role()) = 'owner'
    and (select public.current_user_status()) = 'active'
    and owner_id = (select auth.uid())
  );

create policy "Tenants can view their owner utility rates"
  on public.utility_rates
  for select
  to authenticated
  using (
    (select public.current_user_role()) = 'tenant'
    and (select public.current_user_status()) = 'active'
    and exists (
      select 1
      from public.profiles p
      where p.id = (select auth.uid())
        and p.owner_id = utility_rates.owner_id
    )
  );

-- invoices -------------------------------------------------------------------
drop policy if exists "Admins have full access to invoices" on public.invoices;
drop policy if exists "Rentees can view their own non-draft invoices" on public.invoices;
drop policy if exists "Admins can view all invoices" on public.invoices;
drop policy if exists "Owners have full access to own invoices" on public.invoices;
drop policy if exists "Tenants can view their own non-draft invoices" on public.invoices;

create policy "Admins can view all invoices"
  on public.invoices
  for select
  to authenticated
  using (
    (select public.current_user_role()) = 'admin'
    and (select public.current_user_status()) = 'active'
  );

create policy "Owners have full access to own invoices"
  on public.invoices
  for all
  to authenticated
  using (
    (select public.current_user_role()) = 'owner'
    and (select public.current_user_status()) = 'active'
    and owner_id = (select auth.uid())
  )
  with check (
    (select public.current_user_role()) = 'owner'
    and (select public.current_user_status()) = 'active'
    and owner_id = (select auth.uid())
  );

create policy "Tenants can view their own non-draft invoices"
  on public.invoices
  for select
  to authenticated
  using (
    (select public.current_user_role()) = 'tenant'
    and (select public.current_user_status()) = 'active'
    and rentee_id = (select auth.uid())
    and status <> 'draft'
  );

-- invoice_items --------------------------------------------------------------
drop policy if exists "Admins have full access to invoice items" on public.invoice_items;
drop policy if exists "Rentees can view items for their own non-draft invoices" on public.invoice_items;
drop policy if exists "Admins can view all invoice items" on public.invoice_items;
drop policy if exists "Owners have full access to own invoice items" on public.invoice_items;
drop policy if exists "Tenants can view items for their own non-draft invoices" on public.invoice_items;

create policy "Admins can view all invoice items"
  on public.invoice_items
  for select
  to authenticated
  using (
    (select public.current_user_role()) = 'admin'
    and (select public.current_user_status()) = 'active'
  );

create policy "Owners have full access to own invoice items"
  on public.invoice_items
  for all
  to authenticated
  using (
    (select public.current_user_role()) = 'owner'
    and (select public.current_user_status()) = 'active'
    and exists (
      select 1
      from public.invoices i
      where i.id = invoice_items.invoice_id
        and i.owner_id = (select auth.uid())
    )
  )
  with check (
    (select public.current_user_role()) = 'owner'
    and (select public.current_user_status()) = 'active'
    and exists (
      select 1
      from public.invoices i
      where i.id = invoice_items.invoice_id
        and i.owner_id = (select auth.uid())
    )
  );

create policy "Tenants can view items for their own non-draft invoices"
  on public.invoice_items
  for select
  to authenticated
  using (
    (select public.current_user_role()) = 'tenant'
    and (select public.current_user_status()) = 'active'
    and exists (
      select 1
      from public.invoices i
      where i.id = invoice_items.invoice_id
        and i.rentee_id = (select auth.uid())
        and i.status <> 'draft'
    )
  );

-- payments -------------------------------------------------------------------
drop policy if exists "Admins have full access to payments" on public.payments;
drop policy if exists "Rentees can view their own payments" on public.payments;
drop policy if exists "Admins can view all payments" on public.payments;
drop policy if exists "Owners have full access to own payments" on public.payments;
drop policy if exists "Tenants can view their own payments" on public.payments;

create policy "Admins can view all payments"
  on public.payments
  for select
  to authenticated
  using (
    (select public.current_user_role()) = 'admin'
    and (select public.current_user_status()) = 'active'
  );

create policy "Owners have full access to own payments"
  on public.payments
  for all
  to authenticated
  using (
    (select public.current_user_role()) = 'owner'
    and (select public.current_user_status()) = 'active'
    and owner_id = (select auth.uid())
  )
  with check (
    (select public.current_user_role()) = 'owner'
    and (select public.current_user_status()) = 'active'
    and owner_id = (select auth.uid())
  );

create policy "Tenants can view their own payments"
  on public.payments
  for select
  to authenticated
  using (
    (select public.current_user_role()) = 'tenant'
    and (select public.current_user_status()) = 'active'
    and rentee_id = (select auth.uid())
    and exists (
      select 1
      from public.invoices i
      where i.id = payments.invoice_id
        and i.rentee_id = (select auth.uid())
        and i.status <> 'draft'
    )
  );

-- payment_allocations --------------------------------------------------------
drop policy if exists "Admins have full access to payment_allocations" on public.payment_allocations;
drop policy if exists "Rentees can view own payment_allocations" on public.payment_allocations;
drop policy if exists "Admins can view all payment_allocations" on public.payment_allocations;
drop policy if exists "Owners have full access to own payment_allocations" on public.payment_allocations;
drop policy if exists "Tenants can view own payment_allocations" on public.payment_allocations;

create policy "Admins can view all payment_allocations"
  on public.payment_allocations
  for select
  to authenticated
  using (
    (select public.current_user_role()) = 'admin'
    and (select public.current_user_status()) = 'active'
  );

create policy "Owners have full access to own payment_allocations"
  on public.payment_allocations
  for all
  to authenticated
  using (
    (select public.current_user_role()) = 'owner'
    and (select public.current_user_status()) = 'active'
    and exists (
      select 1
      from public.payments p
      where p.id = payment_allocations.payment_id
        and p.owner_id = (select auth.uid())
    )
  )
  with check (
    (select public.current_user_role()) = 'owner'
    and (select public.current_user_status()) = 'active'
    and exists (
      select 1
      from public.payments p
      where p.id = payment_allocations.payment_id
        and p.owner_id = (select auth.uid())
    )
  );

create policy "Tenants can view own payment_allocations"
  on public.payment_allocations
  for select
  to authenticated
  using (
    (select public.current_user_role()) = 'tenant'
    and (select public.current_user_status()) = 'active'
    and exists (
      select 1
      from public.payments p
      where p.id = payment_allocations.payment_id
        and p.rentee_id = (select auth.uid())
    )
  );

-- audit_logs -----------------------------------------------------------------
drop policy if exists "Admins have full access to audit_logs" on public.audit_logs;
create policy "Admins have full access to audit_logs"
  on public.audit_logs
  for all
  to authenticated
  using (
    (select public.current_user_role()) = 'admin'
    and (select public.current_user_status()) = 'active'
  )
  with check (
    (select public.current_user_role()) = 'admin'
    and (select public.current_user_status()) = 'active'
  );

-- system_settings ------------------------------------------------------------
drop policy if exists "Anyone can read system_settings" on public.system_settings;
create policy "Anyone can read system_settings"
  on public.system_settings
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Admins can manage system_settings" on public.system_settings;
create policy "Admins can manage system_settings"
  on public.system_settings
  for all
  to authenticated
  using (
    (select public.current_user_role()) = 'admin'
    and (select public.current_user_status()) = 'active'
  )
  with check (
    (select public.current_user_role()) = 'admin'
    and (select public.current_user_status()) = 'active'
  );

commit;
