-- RentCue Migration 009: Electricity Meter Reading Dates
-- Adds optional prev_reading_date and curr_reading_date to public.invoice_items,
-- and last_electric_reading_date to public.units to carry forward next month's
-- default Previous Reading Date.

alter table public.invoice_items
  add column if not exists prev_reading_date date,
  add column if not exists curr_reading_date date;

alter table public.units
  add column if not exists last_electric_reading_date date;
