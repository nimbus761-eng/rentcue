-- 007_rentee_phone_self_update.sql
-- Allows authenticated rentees to update ONLY their own phone column in public.profiles
-- while strictly blocking mutations to role, is_active, email, full_name, or passcode_hash.
-- Idempotent migration for RentCue.

-- 1. RLS UPDATE policy for own profile row
drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles
  for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- 2. BEFORE UPDATE trigger guarding protected columns for non-admins
create or replace function public.guard_rentee_profile_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Allow service_role, database migrations/owner, and active admins full updates
  if current_user in ('postgres', 'supabase_admin', 'service_role')
     or current_setting('request.jwt.claim.role', true) = 'service_role'
     or public.is_admin() then
    return new;
  end if;

  -- Non-admins (rentees) may ONLY update their own phone column
  if new.id is distinct from old.id
     or new.role is distinct from old.role
     or new.is_active is distinct from old.is_active
     or new.email is distinct from old.email
     or new.full_name is distinct from old.full_name
     or new.passcode_hash is distinct from old.passcode_hash
     or new.created_at is distinct from old.created_at then
    raise exception 'Permission denied: only the phone number field can be updated.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_rentee_profile_update on public.profiles;
create trigger trg_guard_rentee_profile_update
  before update on public.profiles
  for each row
  execute function public.guard_rentee_profile_update();
