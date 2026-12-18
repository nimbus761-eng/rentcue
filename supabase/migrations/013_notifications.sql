-- 013_notifications.sql
-- Adds in-app notifications, platform announcements, and per-user read tracking
-- with strict 3-role multi-owner Row-Level Security (RLS).

begin;

-- ============================================================================
-- 1. Tables
-- ============================================================================

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles (id) on delete cascade,
  sender_role text not null check (sender_role in ('admin', 'owner')),
  owner_id uuid references public.profiles (id) on delete cascade,
  audience_type text not null check (
    audience_type in ('all', 'owners', 'tenants', 'owner_tenants', 'user')
  ),
  recipient_user_id uuid references public.profiles (id) on delete cascade,
  title text not null,
  body text not null,
  level text not null default 'info' check (level in ('info', 'warning', 'urgent')),
  is_pinned boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.notification_reads (
  notification_id uuid not null references public.notifications (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (notification_id, user_id)
);

-- ============================================================================
-- 2. Indexes
-- ============================================================================

create index if not exists idx_notifications_created_at_desc
  on public.notifications (created_at desc);

create index if not exists idx_notifications_owner_id
  on public.notifications (owner_id);

create index if not exists idx_notifications_recipient_user_id
  on public.notifications (recipient_user_id);

create index if not exists idx_notification_reads_user_id
  on public.notification_reads (user_id);

-- ============================================================================
-- 3. Helper Function for Non-Recursive Tenant Owner Lookup
-- ============================================================================

create or replace function public.current_user_owner_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select owner_id
  from public.profiles
  where id = (select auth.uid())
  limit 1;
$$;

revoke all on function public.current_user_owner_id() from public, anon;
grant execute on function public.current_user_owner_id() to authenticated, service_role;

-- ============================================================================
-- 4. Explicit Data API Grants
-- ============================================================================

revoke all on table public.notifications, public.notification_reads from public, anon;

grant select, insert, update, delete on table public.notifications
  to authenticated, service_role;

grant select, insert, delete on table public.notification_reads
  to authenticated, service_role;

-- ============================================================================
-- 5. Row-Level Security (RLS)
-- ============================================================================

alter table public.notifications enable row level security;
alter table public.notification_reads enable row level security;

-- notifications --------------------------------------------------------------

drop policy if exists "Admins have full access to notifications" on public.notifications;
create policy "Admins have full access to notifications"
  on public.notifications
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

drop policy if exists "Owners can view relevant and sent notifications" on public.notifications;
create policy "Owners can view relevant and sent notifications"
  on public.notifications
  for select
  to authenticated
  using (
    (select public.current_user_role()) = 'owner'
    and (select public.current_user_status()) = 'active'
    and (
      audience_type in ('all', 'owners')
      or (audience_type = 'user' and recipient_user_id = (select auth.uid()))
      or owner_id = (select auth.uid())
    )
  );

drop policy if exists "Owners can create notifications for own tenants" on public.notifications;
create policy "Owners can create notifications for own tenants"
  on public.notifications
  for insert
  to authenticated
  with check (
    (select public.current_user_role()) = 'owner'
    and (select public.current_user_status()) = 'active'
    and sender_id = (select auth.uid())
    and sender_role = 'owner'
    and owner_id = (select auth.uid())
    and (
      (audience_type = 'owner_tenants' and recipient_user_id is null)
      or (
        audience_type = 'user'
        and recipient_user_id is not null
        and exists (
          select 1
          from public.profiles p
          where p.id = notifications.recipient_user_id
            and p.role = 'tenant'
            and p.owner_id = (select auth.uid())
        )
      )
    )
  );

drop policy if exists "Owners can delete own notifications" on public.notifications;
create policy "Owners can delete own notifications"
  on public.notifications
  for delete
  to authenticated
  using (
    (select public.current_user_role()) = 'owner'
    and (select public.current_user_status()) = 'active'
    and sender_id = (select auth.uid())
    and sender_role = 'owner'
    and owner_id = (select auth.uid())
  );

drop policy if exists "Tenants can view notifications addressed to them" on public.notifications;
create policy "Tenants can view notifications addressed to them"
  on public.notifications
  for select
  to authenticated
  using (
    (select public.current_user_role()) = 'tenant'
    and (select public.current_user_status()) = 'active'
    and (
      audience_type in ('all', 'tenants')
      or (
        audience_type = 'owner_tenants'
        and owner_id = (select public.current_user_owner_id())
      )
      or (
        audience_type = 'user'
        and recipient_user_id = (select auth.uid())
      )
    )
  );

-- notification_reads ---------------------------------------------------------

drop policy if exists "Admins can view all notification reads" on public.notification_reads;
create policy "Admins can view all notification reads"
  on public.notification_reads
  for select
  to authenticated
  using (
    (select public.current_user_role()) = 'admin'
    and (select public.current_user_status()) = 'active'
  );

drop policy if exists "Users can view their own notification reads" on public.notification_reads;
create policy "Users can view their own notification reads"
  on public.notification_reads
  for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Owners can view reads for their sent notifications" on public.notification_reads;
create policy "Owners can view reads for their sent notifications"
  on public.notification_reads
  for select
  to authenticated
  using (
    (select public.current_user_role()) = 'owner'
    and (select public.current_user_status()) = 'active'
    and exists (
      select 1
      from public.notifications n
      where n.id = notification_reads.notification_id
        and n.owner_id = (select auth.uid())
    )
  );

drop policy if exists "Users can mark notifications as read" on public.notification_reads;
create policy "Users can mark notifications as read"
  on public.notification_reads
  for insert
  to authenticated
  with check (user_id = (select auth.uid()));

commit;
