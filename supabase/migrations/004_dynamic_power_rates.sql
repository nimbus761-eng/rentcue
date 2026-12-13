-- 004_dynamic_power_rates.sql
-- Adds chronological utility_rates ledger and nullable per-unit kWh override.
-- Idempotent migration for RentCue.

-- ============================================================================
-- 1. Create public.utility_rates
-- ============================================================================

create table if not exists public.utility_rates (
  id uuid primary key default gen_random_uuid(),
  rate_per_kwh numeric(10, 4) not null check (rate_per_kwh > 0),
  effective_label text,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_utility_rates_created_at
  on public.utility_rates (created_at desc);

-- Explicit Data API table grants
revoke all on table public.utility_rates from public, anon;
grant select, insert, update, delete on table public.utility_rates
  to authenticated, service_role;

-- Enable RLS & Policies
alter table public.utility_rates enable row level security;

drop policy if exists "Admins have full access to utility rates" on public.utility_rates;
create policy "Admins have full access to utility rates"
  on public.utility_rates
  for all
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists "Authenticated users can view utility rates" on public.utility_rates;
create policy "Authenticated users can view utility rates"
  on public.utility_rates
  for select
  to authenticated
  using (true);

-- ============================================================================
-- 2. Make public.units.default_kwh_rate nullable (null = inherit global rate)
-- ============================================================================

alter table public.units
  alter column default_kwh_rate drop not null,
  alter column default_kwh_rate drop default;
