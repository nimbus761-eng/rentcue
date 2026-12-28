-- 014_support_tickets.sql
-- Adds two-way Help & Support ticketing tables (support_tickets, support_messages)
-- with readable SUP-1001 numbering, composite indexes, and strict 3-role RLS.

begin;

-- ============================================================================
-- 1. Sequence & Tables
-- ============================================================================

create sequence if not exists public.support_ticket_number_seq
  start with 1001
  increment by 1;

create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  ticket_number text unique not null,
  creator_id uuid not null references public.profiles (id) on delete cascade,
  creator_role text not null check (creator_role in ('tenant', 'owner')),
  target_role text not null check (target_role in ('owner', 'admin')),
  owner_id uuid references public.profiles (id) on delete cascade,
  category text not null check (
    category in ('billing', 'payment', 'utility_meter', 'account', 'bug', 'general')
  ),
  subject text not null,
  status text not null default 'open' check (
    status in ('open', 'in_progress', 'resolved', 'closed')
  ),
  priority text not null default 'normal' check (priority in ('normal', 'urgent')),
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.support_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  sender_role text not null check (sender_role in ('tenant', 'owner', 'admin')),
  body text not null,
  created_at timestamptz not null default now()
);

-- Auto-assign readable ticket_number (SUP-1001, SUP-1002, ...)
create or replace function public.assign_support_ticket_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.ticket_number is null or btrim(new.ticket_number) = '' then
    new.ticket_number := 'SUP-' || nextval('public.support_ticket_number_seq')::text;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_assign_support_ticket_number on public.support_tickets;
create trigger trg_assign_support_ticket_number
  before insert on public.support_tickets
  for each row
  execute function public.assign_support_ticket_number();

-- ============================================================================
-- 2. Indexes
-- ============================================================================

create index if not exists idx_support_tickets_creator_last_msg
  on public.support_tickets (creator_id, last_message_at desc);

create index if not exists idx_support_tickets_owner_target_status
  on public.support_tickets (owner_id, target_role, status);

create index if not exists idx_support_tickets_target_status_last_msg
  on public.support_tickets (target_role, status, last_message_at desc);

create index if not exists idx_support_messages_ticket_created
  on public.support_messages (ticket_id, created_at asc);

-- ============================================================================
-- 3. Explicit Data API Grants
-- ============================================================================

revoke all on table public.support_tickets, public.support_messages from public, anon;

grant select, insert, update on table public.support_tickets
  to authenticated, service_role;

grant select, insert on table public.support_messages
  to authenticated, service_role;

grant usage, select on sequence public.support_ticket_number_seq
  to authenticated, service_role;

-- ============================================================================
-- 4. Row-Level Security (RLS)
-- ============================================================================

alter table public.support_tickets enable row level security;
alter table public.support_messages enable row level security;

-- support_tickets ------------------------------------------------------------

drop policy if exists "Admins can view all support tickets" on public.support_tickets;
create policy "Admins can view all support tickets"
  on public.support_tickets
  for select
  to authenticated
  using (
    (select public.current_user_role()) = 'admin'
    and (select public.current_user_status()) = 'active'
  );

drop policy if exists "Admins can update all support tickets" on public.support_tickets;
create policy "Admins can update all support tickets"
  on public.support_tickets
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

drop policy if exists "Owners can view own and tenant support tickets" on public.support_tickets;
create policy "Owners can view own and tenant support tickets"
  on public.support_tickets
  for select
  to authenticated
  using (
    (select public.current_user_role()) = 'owner'
    and (select public.current_user_status()) = 'active'
    and (
      creator_id = (select auth.uid())
      or (target_role = 'owner' and owner_id = (select auth.uid()))
    )
  );

drop policy if exists "Owners can create platform support tickets" on public.support_tickets;
create policy "Owners can create platform support tickets"
  on public.support_tickets
  for insert
  to authenticated
  with check (
    (select public.current_user_role()) = 'owner'
    and (select public.current_user_status()) = 'active'
    and creator_id = (select auth.uid())
    and creator_role = 'owner'
    and target_role = 'admin'
    and owner_id is null
  );

drop policy if exists "Owners can update accessible support tickets" on public.support_tickets;
create policy "Owners can update accessible support tickets"
  on public.support_tickets
  for update
  to authenticated
  using (
    (select public.current_user_role()) = 'owner'
    and (select public.current_user_status()) = 'active'
    and (
      creator_id = (select auth.uid())
      or (target_role = 'owner' and owner_id = (select auth.uid()))
    )
  )
  with check (
    (select public.current_user_role()) = 'owner'
    and (select public.current_user_status()) = 'active'
    and (
      creator_id = (select auth.uid())
      or (target_role = 'owner' and owner_id = (select auth.uid()))
    )
  );

drop policy if exists "Tenants can view own support tickets" on public.support_tickets;
create policy "Tenants can view own support tickets"
  on public.support_tickets
  for select
  to authenticated
  using (
    (select public.current_user_role()) = 'tenant'
    and (select public.current_user_status()) = 'active'
    and creator_id = (select auth.uid())
  );

drop policy if exists "Tenants can create support tickets" on public.support_tickets;
create policy "Tenants can create support tickets"
  on public.support_tickets
  for insert
  to authenticated
  with check (
    (select public.current_user_role()) = 'tenant'
    and (select public.current_user_status()) = 'active'
    and creator_id = (select auth.uid())
    and creator_role = 'tenant'
    and (
      target_role = 'admin'
      or (
        target_role = 'owner'
        and owner_id = (select public.current_user_owner_id())
      )
    )
  );

drop policy if exists "Tenants can update own support tickets" on public.support_tickets;
create policy "Tenants can update own support tickets"
  on public.support_tickets
  for update
  to authenticated
  using (
    (select public.current_user_role()) = 'tenant'
    and (select public.current_user_status()) = 'active'
    and creator_id = (select auth.uid())
  )
  with check (
    (select public.current_user_role()) = 'tenant'
    and (select public.current_user_status()) = 'active'
    and creator_id = (select auth.uid())
  );

-- support_messages -----------------------------------------------------------

drop policy if exists "Admins can view all support messages" on public.support_messages;
create policy "Admins can view all support messages"
  on public.support_messages
  for select
  to authenticated
  using (
    (select public.current_user_role()) = 'admin'
    and (select public.current_user_status()) = 'active'
  );

drop policy if exists "Admins can insert support messages" on public.support_messages;
create policy "Admins can insert support messages"
  on public.support_messages
  for insert
  to authenticated
  with check (
    (select public.current_user_role()) = 'admin'
    and (select public.current_user_status()) = 'active'
    and sender_id = (select auth.uid())
    and sender_role = 'admin'
  );

drop policy if exists "Owners can view messages on accessible tickets" on public.support_messages;
create policy "Owners can view messages on accessible tickets"
  on public.support_messages
  for select
  to authenticated
  using (
    (select public.current_user_role()) = 'owner'
    and (select public.current_user_status()) = 'active'
    and exists (
      select 1
      from public.support_tickets t
      where t.id = support_messages.ticket_id
        and (
          t.creator_id = (select auth.uid())
          or (t.target_role = 'owner' and t.owner_id = (select auth.uid()))
        )
    )
  );

drop policy if exists "Owners can reply on accessible tickets" on public.support_messages;
create policy "Owners can reply on accessible tickets"
  on public.support_messages
  for insert
  to authenticated
  with check (
    (select public.current_user_role()) = 'owner'
    and (select public.current_user_status()) = 'active'
    and sender_id = (select auth.uid())
    and sender_role = 'owner'
    and exists (
      select 1
      from public.support_tickets t
      where t.id = support_messages.ticket_id
        and (
          t.creator_id = (select auth.uid())
          or (t.target_role = 'owner' and t.owner_id = (select auth.uid()))
        )
    )
  );

drop policy if exists "Tenants can view messages on own tickets" on public.support_messages;
create policy "Tenants can view messages on own tickets"
  on public.support_messages
  for select
  to authenticated
  using (
    (select public.current_user_role()) = 'tenant'
    and (select public.current_user_status()) = 'active'
    and exists (
      select 1
      from public.support_tickets t
      where t.id = support_messages.ticket_id
        and t.creator_id = (select auth.uid())
    )
  );

drop policy if exists "Tenants can reply on own tickets" on public.support_messages;
create policy "Tenants can reply on own tickets"
  on public.support_messages
  for insert
  to authenticated
  with check (
    (select public.current_user_role()) = 'tenant'
    and (select public.current_user_status()) = 'active'
    and sender_id = (select auth.uid())
    and sender_role = 'tenant'
    and exists (
      select 1
      from public.support_tickets t
      where t.id = support_messages.ticket_id
        and t.creator_id = (select auth.uid())
    )
  );

commit;
