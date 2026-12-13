-- 003_split_due_dates_and_pending_meters.sql
-- Adds per-item due dates, pending electricity meter support, and default due days.
-- Idempotent migration for RentCue.

-- 1. invoice_items: per-item due_date override & pending meter flag
alter table public.invoice_items
  add column if not exists due_date date,
  add column if not exists is_pending_meter boolean not null default false;

create index if not exists idx_invoice_items_due_date
  on public.invoice_items (due_date)
  where due_date is not null;

-- 2. invoices: quick flag for statements awaiting a meter reading
alter table public.invoices
  add column if not exists has_pending_items boolean not null default false;

create index if not exists idx_invoices_has_pending_items
  on public.invoices (has_pending_items)
  where has_pending_items = true;

-- 3. units: optional default rent_due_day (1-31)
alter table public.units
  add column if not exists rent_due_day integer;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'units_rent_due_day_check'
      and conrelid = 'public.units'::regclass
  ) then
    alter table public.units
      add constraint units_rent_due_day_check
      check (rent_due_day is null or (rent_due_day >= 1 and rent_due_day <= 31));
  end if;
end $$;

-- 4. unit_recurring_charges: optional default due_day (1-31)
alter table public.unit_recurring_charges
  add column if not exists due_day integer;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'unit_recurring_charges_due_day_check'
      and conrelid = 'public.unit_recurring_charges'::regclass
  ) then
    alter table public.unit_recurring_charges
      add constraint unit_recurring_charges_due_day_check
      check (due_day is null or (due_day >= 1 and due_day <= 31));
  end if;
end $$;
