-- 005_advance_and_postpaid_billing.sql
-- Adds mixed Advance (Prepaid) / Postpaid billing modes, coverage periods,
-- and held advance rent / security deposit tracking per unit.
-- Idempotent migration for RentCue.

-- 1. units: rent_billing_mode + held advance/deposit balances
alter table public.units
  add column if not exists rent_billing_mode text not null default 'advance',
  add column if not exists advance_rent_held numeric(10, 2) not null default 0,
  add column if not exists security_deposit_held numeric(10, 2) not null default 0;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'units_rent_billing_mode_check'
      and conrelid = 'public.units'::regclass
  ) then
    alter table public.units
      add constraint units_rent_billing_mode_check
      check (rent_billing_mode in ('advance', 'postpaid'));
  end if;
end $$;

-- 2. unit_recurring_charges: billing_mode ('advance' | 'postpaid')
alter table public.unit_recurring_charges
  add column if not exists billing_mode text not null default 'postpaid';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'unit_recurring_charges_billing_mode_check'
      and conrelid = 'public.unit_recurring_charges'::regclass
  ) then
    alter table public.unit_recurring_charges
      add constraint unit_recurring_charges_billing_mode_check
      check (billing_mode in ('advance', 'postpaid'));
  end if;
end $$;

-- 3. invoice_items: billing_mode ('advance' | 'postpaid' | 'one_time') + coverage_period
alter table public.invoice_items
  add column if not exists billing_mode text not null default 'postpaid',
  add column if not exists coverage_period text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'invoice_items_billing_mode_check'
      and conrelid = 'public.invoice_items'::regclass
  ) then
    alter table public.invoice_items
      add constraint invoice_items_billing_mode_check
      check (billing_mode in ('advance', 'postpaid', 'one_time'));
  end if;
end $$;
