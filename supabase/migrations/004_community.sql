-- =====================================================================
--  004: Community features
--  Announcements · Events + RSVPs · Emergency contacts · Complaints
--  Blood group + volunteers · Family ID code · App notifications
--  Run ONCE in Supabase > SQL Editor.
-- =====================================================================

-- ---------------------------------------------------------------------
-- A. Family members: blood group + volunteer
-- ---------------------------------------------------------------------
alter table public.members add column if not exists blood_group text
  check (blood_group in ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'));
alter table public.members add column if not exists is_volunteer boolean not null default false;
alter table public.members add column if not exists volunteer_skills text
  check (char_length(volunteer_skills) <= 120);
create index if not exists members_blood_group_idx on public.members (blood_group);

-- ---------------------------------------------------------------------
-- B. Households: a short family ID for the digital ID card (PC-1001, PC-1002 …)
-- ---------------------------------------------------------------------
create sequence if not exists public.family_code_seq start 1001;
alter table public.households add column if not exists family_code text unique
  default ('PC-' || nextval('public.family_code_seq'));

-- Families may only fill in these columns (never family_code or owner changes)
revoke insert, update on public.households from authenticated;
grant insert (owner_id, house_name, house_number, address, local_area, extra_contact) on public.households to authenticated;
grant update (house_name, house_number, address, local_area, extra_contact) on public.households to authenticated;
grant usage on sequence public.family_code_seq to authenticated;

-- ---------------------------------------------------------------------
-- C. Announcements (admins post, approved members read)
-- ---------------------------------------------------------------------
create table if not exists public.announcements (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (char_length(title) between 3 and 120),
  body        text not null check (char_length(body) between 1 and 2000),
  is_pinned   boolean not null default false,
  created_by  uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists announcements_created_idx on public.announcements (created_at desc);

-- ---------------------------------------------------------------------
-- D. Events + who is coming
-- ---------------------------------------------------------------------
create table if not exists public.events (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (char_length(title) between 3 and 120),
  description text check (char_length(description) <= 2000),
  starts_at   timestamptz not null,
  location    text check (char_length(location) <= 150),
  created_by  uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists events_starts_idx on public.events (starts_at);

create table if not exists public.event_rsvps (
  event_id     uuid not null references public.events(id) on delete cascade,
  household_id uuid not null references public.households(id) on delete cascade,
  going        boolean not null,
  people       int not null default 1 check (people between 1 and 50),
  updated_at   timestamptz not null default now(),
  primary key (event_id, household_id)
);

-- ---------------------------------------------------------------------
-- E. Emergency contacts
-- ---------------------------------------------------------------------
create table if not exists public.emergency_contacts (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 2 and 80),
  category    text not null check (category in
                ('Ambulance', 'Hospital', 'Police', 'Fire', 'Committee', 'Electricity', 'Water', 'Other')),
  phone       text not null check (phone ~ '^\+?[0-9 ]{3,20}$'),
  notes       text check (char_length(notes) <= 150),
  sort_order  int not null default 0,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- F. Complaints & requests (a family reports, admins handle)
-- ---------------------------------------------------------------------
create table if not exists public.complaints (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  created_by   uuid default auth.uid() references public.profiles(id) on delete set null,
  category     text not null check (category in
                 ('Street light', 'Water', 'Road', 'Waste', 'Drainage', 'Electricity', 'Other')),
  title        text not null check (char_length(title) between 3 and 120),
  description  text check (char_length(description) <= 1000),
  status       text not null default 'open' check (status in ('open', 'in_progress', 'resolved')),
  admin_note   text check (char_length(admin_note) <= 500),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists complaints_status_idx on public.complaints (status, created_at desc);

-- ---------------------------------------------------------------------
-- G. App notifications: each phone/browser that turned them on
-- ---------------------------------------------------------------------
create table if not exists public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  endpoint    text not null unique check (endpoint ~ '^https://' and char_length(endpoint) < 2000),
  p256dh      text not null check (char_length(p256dh) < 200),
  auth        text not null check (char_length(auth) < 100),
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- H. Automatic actions
-- ---------------------------------------------------------------------
drop trigger if exists complaints_updated_at on public.complaints;
create trigger complaints_updated_at before update on public.complaints for each row execute function public.set_updated_at();
drop trigger if exists rsvps_updated_at on public.event_rsvps;
create trigger rsvps_updated_at before update on public.event_rsvps for each row execute function public.set_updated_at();

drop trigger if exists audit_announcements on public.announcements;
create trigger audit_announcements after insert or update or delete on public.announcements for each row execute function public.log_change();
drop trigger if exists audit_events on public.events;
create trigger audit_events after insert or update or delete on public.events for each row execute function public.log_change();
drop trigger if exists audit_emergency_contacts on public.emergency_contacts;
create trigger audit_emergency_contacts after insert or update or delete on public.emergency_contacts for each row execute function public.log_change();
drop trigger if exists audit_complaints on public.complaints;
create trigger audit_complaints after insert or update or delete on public.complaints for each row execute function public.log_change();

-- How many families / people are coming to each event (numbers only, no names)
create or replace function public.event_counts()
returns table (event_id uuid, families bigint, people bigint)
language sql stable security definer set search_path = '' as $$
  select r.event_id, count(*), coalesce(sum(r.people), 0)
    from public.event_rsvps r
   where r.going and public.is_approved()
   group by r.event_id;
$$;

-- Save this phone's notification subscription for the logged-in person.
-- Waiting (pending) people may save one too, so they hear when they are approved.
-- (if another account used this phone before, it moves to the current person)
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.is_active and p.status in ('pending', 'approved')
  ) then raise exception 'NOT_ALLOWED'; end if;
  delete from public.push_subscriptions where endpoint = p_endpoint;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth);
end;
$$;

-- ---------------------------------------------------------------------
-- I. Security rules
-- ---------------------------------------------------------------------
alter table public.announcements      enable row level security;
alter table public.events             enable row level security;
alter table public.event_rsvps        enable row level security;
alter table public.emergency_contacts enable row level security;
alter table public.complaints         enable row level security;
alter table public.push_subscriptions enable row level security;

revoke all on public.announcements, public.events, public.event_rsvps, public.emergency_contacts,
              public.complaints, public.push_subscriptions from anon;

-- Announcements, events, emergency contacts: approved members read, admins manage
drop policy if exists "announcements_read" on public.announcements;
drop policy if exists "announcements_admin" on public.announcements;
create policy "announcements_read" on public.announcements for select to authenticated using (public.is_approved());
create policy "announcements_admin" on public.announcements for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "events_read" on public.events;
drop policy if exists "events_admin" on public.events;
create policy "events_read" on public.events for select to authenticated using (public.is_approved());
create policy "events_admin" on public.events for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "contacts_read" on public.emergency_contacts;
drop policy if exists "contacts_admin" on public.emergency_contacts;
create policy "contacts_read" on public.emergency_contacts for select to authenticated using (public.is_approved());
create policy "contacts_admin" on public.emergency_contacts for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- RSVPs: a family answers only for its own house; admins can see all answers
drop policy if exists "rsvps_own" on public.event_rsvps;
drop policy if exists "rsvps_admin_read" on public.event_rsvps;
create policy "rsvps_own" on public.event_rsvps for all to authenticated
  using (public.owns_household(household_id)) with check (public.owns_household(household_id));
create policy "rsvps_admin_read" on public.event_rsvps for select to authenticated using (public.is_admin());

-- Complaints: a family sees and creates only its own; only admins change status / reply / delete
drop policy if exists "complaints_read" on public.complaints;
drop policy if exists "complaints_create" on public.complaints;
drop policy if exists "complaints_admin_update" on public.complaints;
drop policy if exists "complaints_admin_delete" on public.complaints;
create policy "complaints_read" on public.complaints for select to authenticated
  using (public.owns_household(household_id) or public.is_admin());
create policy "complaints_create" on public.complaints for insert to authenticated
  with check (public.owns_household(household_id) and created_by = auth.uid());
create policy "complaints_admin_update" on public.complaints for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "complaints_admin_delete" on public.complaints for delete to authenticated using (public.is_admin());
revoke insert, update on public.complaints from authenticated;
grant insert (household_id, category, title, description) on public.complaints to authenticated;
grant update (status, admin_note) on public.complaints to authenticated;

-- Notification subscriptions: people see / remove only their own (the server sends with the secret key)
drop policy if exists "push_own" on public.push_subscriptions;
create policy "push_own" on public.push_subscriptions for select to authenticated using (user_id = auth.uid());
drop policy if exists "push_own_delete" on public.push_subscriptions;
create policy "push_own_delete" on public.push_subscriptions for delete to authenticated using (user_id = auth.uid());
revoke insert, update on public.push_subscriptions from authenticated;

-- Functions
revoke execute on function public.event_counts(), public.save_push_subscription(text, text, text) from public, anon;
grant execute on function public.event_counts(), public.save_push_subscription(text, text, text) to authenticated;
