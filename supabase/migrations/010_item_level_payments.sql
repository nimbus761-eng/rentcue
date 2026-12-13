-- RentCue Migration 010: Item-Level Payments & Payment Allocations
-- Adds amount_paid, is_paid, and paid_at to public.invoice_items, creates
-- public.payment_allocations with strict RLS, and backfills already-paid invoices.

-- 1. Extend public.invoice_items for per-item settlement tracking
alter table public.invoice_items
  add column if not exists amount_paid numeric(10,2) not null default 0,
  add column if not exists is_paid boolean not null default false,
  add column if not exists paid_at timestamptz;

-- 2. Create public.payment_allocations table
create table if not exists public.payment_allocations (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments(id) on delete cascade,
  invoice_item_id uuid not null references public.invoice_items(id) on delete cascade,
  amount numeric(10,2) not null check (amount > 0)
);

create index if not exists idx_payment_allocations_payment_id
  on public.payment_allocations (payment_id);

create index if not exists idx_payment_allocations_invoice_item_id
  on public.payment_allocations (invoice_item_id);

-- 3. Explicit Data API grants (matching Supabase hardened defaults)
revoke all on table public.payment_allocations from public, anon;
grant select, insert, update, delete on table public.payment_allocations
  to authenticated, service_role;

-- 4. Row-Level Security on public.payment_allocations
alter table public.payment_allocations enable row level security;

drop policy if exists "Admins have full access to payment_allocations"
  on public.payment_allocations;
create policy "Admins have full access to payment_allocations"
  on public.payment_allocations
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Rentees can view own payment_allocations"
  on public.payment_allocations;
create policy "Rentees can view own payment_allocations"
  on public.payment_allocations
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.payments p
      where p.id = payment_allocations.payment_id
        and p.rentee_id = auth.uid()
    )
  );

-- 5. Backfill existing 'paid' invoices so their items reflect settled status
update public.invoice_items ii
set
  amount_paid = greatest(0, ii.amount),
  is_paid = true,
  paid_at = coalesce(
    ii.paid_at,
    (
      select max(p.paid_at)
      from public.payments p
      where p.invoice_id = ii.invoice_id
    ),
    now()
  )
from public.invoices inv
where inv.id = ii.invoice_id
  and inv.status = 'paid'
  and ii.is_paid = false
  and ii.is_pending_meter = false;
