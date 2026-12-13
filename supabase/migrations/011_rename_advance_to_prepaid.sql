-- 011_rename_advance_to_prepaid.sql
-- Safely migrates all 'advance' billing mode values and the advance_rent_held
-- column to 'prepaid' / prepaid_rent_held while preserving all existing records.

begin;

-- 1. Update public.units (rent_billing_mode & column rename)
alter table public.units
  drop constraint if exists units_rent_billing_mode_check;

update public.units
set rent_billing_mode = 'prepaid'
where rent_billing_mode = 'advance';

alter table public.units
  alter column rent_billing_mode set default 'prepaid',
  add constraint units_rent_billing_mode_check
    check (rent_billing_mode in ('prepaid', 'postpaid'));

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'units'
      and column_name = 'advance_rent_held'
  ) then
    alter table public.units
      rename column advance_rent_held to prepaid_rent_held;
  end if;
end $$;

-- 2. Update public.unit_recurring_charges (billing_mode)
alter table public.unit_recurring_charges
  drop constraint if exists unit_recurring_charges_billing_mode_check;

update public.unit_recurring_charges
set billing_mode = 'prepaid'
where billing_mode = 'advance';

alter table public.unit_recurring_charges
  add constraint unit_recurring_charges_billing_mode_check
    check (billing_mode in ('prepaid', 'postpaid'));

-- 3. Update public.invoice_items (billing_mode & coverage_period text)
alter table public.invoice_items
  drop constraint if exists invoice_items_billing_mode_check;

update public.invoice_items
set billing_mode = 'prepaid'
where billing_mode = 'advance';

update public.invoice_items
set coverage_period = replace(
  replace(coverage_period, '(1 Mo. Advance)', '(Prepaid)'),
  'Advance',
  'Prepaid'
)
where coverage_period like '%Advance%';

alter table public.invoice_items
  add constraint invoice_items_billing_mode_check
    check (billing_mode in ('prepaid', 'postpaid', 'one_time'));

commit;
