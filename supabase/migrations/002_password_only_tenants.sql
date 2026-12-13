-- 002_password_only_tenants.sql
-- Adds server-side HMAC-SHA256 passcode lookup column for password-only tenant sign-in.
-- Idempotent migration for RentCue.

alter table public.profiles
  add column if not exists passcode_hash text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_passcode_hash_key'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_passcode_hash_key unique (passcode_hash);
  end if;
end $$;
