-- 015_support_responder_only_rls.sql
-- Restricts UPDATE on public.support_tickets strictly to the responder handling
-- the ticket:
--   - Tenants: no UPDATE policy at all
--   - Owners: UPDATE only where target_role = 'owner' and owner_id = auth.uid()
--             (cannot update their own tickets sent to Platform Support)
--   - Admins: UPDATE policy retained for platform support triage

begin;

drop policy if exists "Tenants can update own support tickets"
  on public.support_tickets;

drop policy if exists "Owners can update accessible support tickets"
  on public.support_tickets;

drop policy if exists "Owners can update assigned tenant support tickets"
  on public.support_tickets;

create policy "Owners can update assigned tenant support tickets"
  on public.support_tickets
  for update
  to authenticated
  using (
    (select public.current_user_role()) = 'owner'
    and (select public.current_user_status()) = 'active'
    and target_role = 'owner'
    and owner_id = (select auth.uid())
  )
  with check (
    (select public.current_user_role()) = 'owner'
    and (select public.current_user_status()) = 'active'
    and target_role = 'owner'
    and owner_id = (select auth.uid())
  );

commit;
