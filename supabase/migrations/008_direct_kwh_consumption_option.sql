-- RentCue Migration 008: Direct kWh Consumption Option for Electricity Charges
-- Converts public.invoice_items.consumption from a generated column into a regular
-- writable column (preserving all existing values) and adds consumption_mode.

-- 1. Drop generated expression on consumption safely (idempotent)
do $$
begin
  if exists (
    select 1
    from pg_attribute a
    join pg_class c on c.oid = a.attrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'invoice_items'
      and a.attname = 'consumption'
      and a.attgenerated <> ''
  ) then
    alter table public.invoice_items
      alter column consumption drop expression;
  end if;
end $$;

-- 2. Add consumption_mode column ('meter_readings' | 'direct_kwh')
alter table public.invoice_items
  add column if not exists consumption_mode text not null default 'meter_readings'
    check (consumption_mode in ('meter_readings', 'direct_kwh'));
