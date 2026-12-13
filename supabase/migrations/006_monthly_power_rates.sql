-- 006_monthly_power_rates.sql
-- Upgrades public.utility_rates to a structured Monthly Power Rate Schedule (YYYY-MM).
-- Idempotent migration for RentCue.

-- 1. Add billing_month and updated_at columns
alter table public.utility_rates
  add column if not exists billing_month text,
  add column if not exists updated_at timestamptz not null default now();

-- 2. Backfill any existing rows missing billing_month
update public.utility_rates
set billing_month = to_char(created_at at time zone 'Asia/Manila', 'YYYY-MM')
where billing_month is null;

-- 3. Deduplicate existing rows so each billing_month keeps only its latest rate
delete from public.utility_rates a
using public.utility_rates b
where a.billing_month = b.billing_month
  and (
    a.created_at < b.created_at
    or (a.created_at = b.created_at and a.id < b.id)
  );

-- 4. Enforce NOT NULL, YYYY-MM format check, and unique constraint on billing_month
alter table public.utility_rates
  alter column billing_month set not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'utility_rates_billing_month_format_check'
      and conrelid = 'public.utility_rates'::regclass
  ) then
    alter table public.utility_rates
      add constraint utility_rates_billing_month_format_check
      check (billing_month ~ '^\d{4}-\d{2}$');
  end if;
end $$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'utility_rates_billing_month_unique'
      and conrelid = 'public.utility_rates'::regclass
  ) then
    alter table public.utility_rates
      add constraint utility_rates_billing_month_unique
      unique (billing_month);
  end if;
end $$;

create index if not exists idx_utility_rates_billing_month_desc
  on public.utility_rates (billing_month desc);
