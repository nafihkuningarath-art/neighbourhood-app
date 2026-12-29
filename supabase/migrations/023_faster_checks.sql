-- =====================================================================
--  023: FASTER DATABASE CHECKS (no change to who can see what)
--  Before: "is this person an admin?" was asked again for EVERY row.
--  Now: it is asked once per request. Same rules, same results.
--  Safe to run more than once. Run in: Supabase > SQL Editor > New query > Run
-- =====================================================================
begin;

alter policy "profiles_select" on public.profiles
  using (id = (select auth.uid()) or (select public.is_admin()));
alter policy "profiles_update_own" on public.profiles
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
alter policy "profiles_update_admin" on public.profiles
  using ((select public.is_admin())) with check ((select public.is_admin()));

alter policy "households_select" on public.households
  using ((select public.is_admin()) or (owner_id = (select auth.uid()) and (select public.is_approved())));
alter policy "households_update" on public.households
  using ((select public.is_admin()) or (owner_id = (select auth.uid()) and (select public.is_approved())));
alter policy "households_delete" on public.households
  using ((select public.is_admin()));

alter policy "members_all" on public.members
  using ((select public.is_admin()) or public.owns_household(household_id));

alter policy "audit_select" on public.audit_logs using ((select public.is_admin()));
alter policy "settings_select" on public.app_settings using ((select public.is_admin()));

alter policy "announcements_read" on public.announcements using ((select public.is_approved()));
alter policy "announcements_admin" on public.announcements using ((select public.is_admin()));
alter policy "events_read" on public.events using ((select public.is_approved()));
alter policy "events_admin" on public.events using ((select public.is_admin()));
alter policy "contacts_read" on public.emergency_contacts using ((select public.is_approved()));
alter policy "contacts_admin" on public.emergency_contacts using ((select public.is_admin()));

alter policy "rsvps_admin_read" on public.event_rsvps using ((select public.is_admin()));
alter policy "complaints_read" on public.complaints
  using ((select public.is_admin()) or public.owns_household(household_id));
alter policy "complaints_admin_update" on public.complaints using ((select public.is_admin()));
alter policy "complaints_admin_delete" on public.complaints using ((select public.is_admin()));
alter policy "blood_read" on public.blood_requests
  using ((select public.is_admin()) or public.owns_household(household_id));
alter policy "blood_admin_update" on public.blood_requests using ((select public.is_admin()));
alter policy "blood_admin_delete" on public.blood_requests using ((select public.is_admin()));
alter policy "push_own" on public.push_subscriptions using (user_id = (select auth.uid()));
alter policy "push_own_delete" on public.push_subscriptions using (user_id = (select auth.uid()));
alter policy "invites_admin_read" on public.invites using ((select public.is_admin()));

-- Quick lookups for a family's own requests (these were read row by row)
create index if not exists complaints_household_idx on public.complaints (household_id);
create index if not exists blood_requests_household_idx on public.blood_requests (household_id);
create index if not exists event_rsvps_household_idx on public.event_rsvps (household_id);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

commit;
