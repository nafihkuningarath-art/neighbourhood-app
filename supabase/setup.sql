-- =====================================================================
--  NEIGHBOURHOOD HOME & MEMBER PLATFORM — DATABASE SETUP
--  How to use: Supabase dashboard > SQL Editor > New query >
--  paste this whole file > click RUN (only once).
-- =====================================================================


-- ---------------------------------------------------------------------
-- 0. PHONE NUMBER CHECK (used by the tables below)
-- ---------------------------------------------------------------------

-- Country code + number, digits only, no 0 after the country code (e.g. 919876543210, 971501234567).
-- Same list as src/lib/countries.ts: change both together.
create or replace function public.is_valid_mobile(m text)
returns boolean language sql immutable set search_path = '' as $$
  select m ~ ('^(' ||
    '91[6-9][0-9]{9}'   || '|' ||  -- India (10 digits, starts 6-9)
    '971[1-9][0-9]{8}'  || '|' ||  -- UAE
    '966[1-9][0-9]{8}'  || '|' ||  -- Saudi Arabia
    '974[1-9][0-9]{7}'  || '|' ||  -- Qatar
    '968[1-9][0-9]{7}'  || '|' ||  -- Oman
    '965[1-9][0-9]{7}'  || '|' ||  -- Kuwait
    '973[1-9][0-9]{7}'  || '|' ||  -- Bahrain
    '44[1-9][0-9]{9}'   || '|' ||  -- United Kingdom
    '1[1-9][0-9]{9}'    || '|' ||  -- USA / Canada
    '61[1-9][0-9]{8}'   || '|' ||  -- Australia
    '64[1-9][0-9]{7,9}' || '|' ||  -- New Zealand
    '353[1-9][0-9]{8}'  || '|' ||  -- Ireland
    '49[1-9][0-9]{9,10}' || '|' ||  -- Germany
    '65[1-9][0-9]{7}'   || '|' ||  -- Singapore
    '60[1-9][0-9]{8,9}' || '|' ||  -- Malaysia
    '960[1-9][0-9]{6}'  || '|' ||  -- Maldives
    '39[1-9][0-9]{8,9}' || '|' ||  -- Italy
    '41[1-9][0-9]{8}'              -- Switzerland
  || ')$');
$$;


-- ---------------------------------------------------------------------
-- 1. TABLES
-- ---------------------------------------------------------------------

-- Settings (only 1 row). Holds the secret neighbourhood code.
create extension if not exists pgcrypto with schema extensions;

create table public.app_settings (
  id              int primary key default 1 check (id = 1),
  invite_code     text not null,
  admin_code_hash text,  -- scrambled "make admin" password; set it with the command at the end of this file
  updated_at      timestamptz not null default now()
);
insert into public.app_settings (invite_code) values ('CHANGE-ME-2026');

-- Every person who logs in
create table public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  full_name     text not null check (char_length(full_name) between 2 and 100),
  mobile        text not null unique check (public.is_valid_mobile(mobile)),
  role          text not null default 'resident' check (role in ('resident', 'admin')),
  status        text not null default 'pending'  check (status in ('pending', 'approved', 'rejected')),
  is_active     boolean not null default true,
  consent_given boolean not null default false,
  approved_by   uuid references public.profiles(id) on delete set null,
  approved_at   timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- One house per resident
create table public.households (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null unique references public.profiles(id) on delete cascade,
  house_name    text not null,
  house_number  text not null unique,
  address       text,
  local_area    text,
  extra_contact text check (extra_contact is null or public.is_valid_mobile(extra_contact)),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- Family members inside a house
create table public.members (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households(id) on delete cascade,
  full_name     text not null,
  date_of_birth date,
  gender        text check (gender in ('Male', 'Female', 'Other')),
  relation      text not null,
  mobile        text check (mobile is null or public.is_valid_mobile(mobile)),
  occupation    text,
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- Record of who changed what (no personal details stored here)
create table public.audit_logs (
  id          bigint generated always as identity primary key,
  actor_id    uuid references public.profiles(id) on delete set null,
  action      text not null,
  table_name  text not null,
  record_id   uuid,
  created_at  timestamptz not null default now()
);

create index on public.members (household_id);
create index on public.profiles (status);
create index on public.audit_logs (created_at desc);


-- ---------------------------------------------------------------------
-- 2. HELPER CHECKS (used by the security rules)
-- ---------------------------------------------------------------------

-- Is the logged-in person an approved, active admin?
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin'
      and p.status = 'approved' and p.is_active
  );
$$;

-- Is the logged-in person approved and active?
create or replace function public.is_approved()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.status = 'approved' and p.is_active
  );
$$;

-- Does this house belong to the logged-in (approved) person?
create or replace function public.owns_household(hid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_approved() and exists (
    select 1 from public.households h
    where h.id = hid and h.owner_id = auth.uid()
  );
$$;


-- Daily keep-alive call so the free project doesn't pause (reads no tables)
create or replace function public.ping()
returns int language sql stable set search_path = '' as $$
  select 1;
$$;


-- ---------------------------------------------------------------------
-- 3. AUTOMATIC ACTIONS (triggers)
-- ---------------------------------------------------------------------

-- Keep "updated_at" correct
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_updated_at   before update on public.profiles   for each row execute function public.set_updated_at();
create trigger households_updated_at before update on public.households for each row execute function public.set_updated_at();
create trigger members_updated_at    before update on public.members    for each row execute function public.set_updated_at();

-- Log every add / edit / delete on houses and members
create or replace function public.log_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  rec_id uuid;
begin
  if tg_op = 'DELETE' then rec_id := old.id; else rec_id := new.id; end if;
  insert into public.audit_logs (actor_id, action, table_name, record_id)
  values (auth.uid(), lower(tg_op), tg_table_name, rec_id);
  return null;
end;
$$;

create trigger audit_households after insert or update or delete on public.households for each row execute function public.log_change();
create trigger audit_members    after insert or update or delete on public.members    for each row execute function public.log_change();

-- When someone registers (step 1, BEFORE saving): check the neighbourhood
-- code + consent, then remove the code so it is never stored on the account
create or replace function public.check_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_code   text;
  v_mobile text;
begin
  select invite_code into v_code from public.app_settings where id = 1;

  if coalesce(new.raw_user_meta_data ->> 'invite_code', '') <> v_code then
    raise exception 'INVALID_INVITE_CODE';
  end if;

  -- The mobile must be a valid number for one of our countries, and the login email must be <that mobile>@...
  v_mobile := coalesce(new.raw_user_meta_data ->> 'mobile', '');
  if not public.is_valid_mobile(v_mobile) or split_part(coalesce(new.email, ''), '@', 1) <> v_mobile then
    raise exception 'INVALID_SIGNUP';
  end if;

  if coalesce((new.raw_user_meta_data ->> 'consent')::boolean, false) is not true then
    raise exception 'CONSENT_REQUIRED';
  end if;

  new.raw_user_meta_data := new.raw_user_meta_data - 'invite_code';
  return new;
end;
$$;

-- Step 2, AFTER saving: create their profile with status = 'pending'
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, mobile, consent_given)
  values (
    new.id,
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'mobile',
    true
  );
  return new;
end;
$$;

create trigger before_auth_user_created
  before insert on auth.users
  for each row execute function public.check_new_user();

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();


-- ---------------------------------------------------------------------
-- 4. ADMIN-ONLY ACTIONS (called from the admin dashboard)
-- ---------------------------------------------------------------------

create or replace function public.approve_user(target uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  update public.profiles
     set status = 'approved', is_active = true,
         approved_by = auth.uid(), approved_at = now()
   where id = target;
  insert into public.audit_logs (actor_id, action, table_name, record_id)
  values (auth.uid(), 'approve_user', 'profiles', target);
end;
$$;

create or replace function public.reject_user(target uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  if target = auth.uid() then raise exception 'CANNOT_CHANGE_SELF'; end if;
  if not exists (select 1 from public.profiles where id = target and status = 'pending') then
    raise exception 'NOT_PENDING';
  end if;
  update public.profiles set status = 'rejected', is_active = false where id = target;
  insert into public.audit_logs (actor_id, action, table_name, record_id)
  values (auth.uid(), 'reject_user', 'profiles', target);
end;
$$;

create or replace function public.set_user_active(target uuid, active boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  if target = auth.uid() then raise exception 'CANNOT_CHANGE_SELF'; end if;
  update public.profiles set is_active = active where id = target;
  insert into public.audit_logs (actor_id, action, table_name, record_id)
  values (auth.uid(), case when active then 'activate_user' else 'deactivate_user' end, 'profiles', target);
end;
$$;

create or replace function public.set_user_role(target uuid, new_role text, admin_code text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_hash text;
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  if target = auth.uid() then raise exception 'CANNOT_CHANGE_SELF'; end if;
  if new_role not in ('resident', 'admin') then raise exception 'INVALID_ROLE'; end if;

  select admin_code_hash into v_hash from public.app_settings where id = 1;
  if v_hash is null then raise exception 'ADMIN_CODE_NOT_SET'; end if;
  if admin_code is null or extensions.crypt(admin_code, v_hash) <> v_hash then
    raise exception 'WRONG_ADMIN_CODE';
  end if;

  update public.profiles set role = new_role where id = target;
  insert into public.audit_logs (actor_id, action, table_name, record_id)
  values (auth.uid(), 'set_role_' || new_role, 'profiles', target);
end;
$$;

create or replace function public.update_invite_code(new_code text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  if char_length(coalesce(new_code, '')) < 6 then raise exception 'CODE_TOO_SHORT'; end if;
  update public.app_settings set invite_code = new_code, updated_at = now() where id = 1;
  insert into public.audit_logs (actor_id, action, table_name)
  values (auth.uid(), 'update_invite_code', 'app_settings');
end;
$$;

create or replace function public.admin_stats()
returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  return json_build_object(
    'households', (select count(*) from public.households),
    'members',    (select count(*) from public.members),
    'pending',    (select count(*) from public.profiles where status = 'pending'),
    'approved',   (select count(*) from public.profiles where status = 'approved'),
    'male',       (select count(*) from public.members where gender = 'Male'),
    'female',     (select count(*) from public.members where gender = 'Female'),
    'children',   (select count(*) from public.members where date_of_birth > current_date - interval '18 years'),
    'adults',     (select count(*) from public.members where date_of_birth <= current_date - interval '18 years'
                                                        and date_of_birth >  current_date - interval '60 years'),
    'seniors',    (select count(*) from public.members where date_of_birth <= current_date - interval '60 years'),
    'no_dob',     (select count(*) from public.members where date_of_birth is null)
  );
end;
$$;

-- Admin viewed a household or downloaded data: keep a record
create or replace function public.log_admin_action(p_action text, p_record uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  if p_action not in ('view_household', 'export_data') then raise exception 'INVALID_ACTION'; end if;
  insert into public.audit_logs (actor_id, action, table_name, record_id)
  values (auth.uid(), p_action, 'households', p_record);
end;
$$;


-- ---------------------------------------------------------------------
-- 5. SECURITY RULES (Row Level Security)
-- ---------------------------------------------------------------------

alter table public.app_settings enable row level security;
alter table public.profiles     enable row level security;
alter table public.households   enable row level security;
alter table public.members      enable row level security;
alter table public.audit_logs   enable row level security;

-- Logged-out visitors get NOTHING
revoke all on public.app_settings, public.profiles, public.households,
              public.members, public.audit_logs from anon;

-- PROFILES: see your own, admins see all.
-- Users can only change their NAME (never role / status / mobile).
create policy "profiles_select" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy "profiles_update_own" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
create policy "profiles_update_admin" on public.profiles for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
revoke insert, update, delete on public.profiles from authenticated;
grant update (full_name) on public.profiles to authenticated;

-- HOUSEHOLDS: approved residents manage only their own house; admins manage all
create policy "households_select" on public.households for select to authenticated
  using ((owner_id = auth.uid() and public.is_approved()) or public.is_admin());
create policy "households_insert" on public.households for insert to authenticated
  with check ((owner_id = auth.uid() and public.is_approved()) or public.is_admin());
create policy "households_update" on public.households for update to authenticated
  using ((owner_id = auth.uid() and public.is_approved()) or public.is_admin())
  with check ((owner_id = auth.uid() and public.is_approved()) or public.is_admin());
create policy "households_delete" on public.households for delete to authenticated
  using (public.is_admin());

-- MEMBERS: approved residents manage only their own family; admins manage all
create policy "members_all" on public.members for all to authenticated
  using (public.owns_household(household_id) or public.is_admin())
  with check (public.owns_household(household_id) or public.is_admin());

-- AUDIT LOGS: admins can read, nobody can edit or delete
create policy "audit_select" on public.audit_logs for select to authenticated
  using (public.is_admin());
revoke insert, update, delete on public.audit_logs from authenticated;

-- SETTINGS: admins can read; changes only through update_invite_code()
create policy "settings_select" on public.app_settings for select to authenticated
  using (public.is_admin());
revoke insert, update, delete on public.app_settings from authenticated;
revoke select on public.app_settings from authenticated;
grant select (id, invite_code, updated_at) on public.app_settings to authenticated;

-- Functions: logged-out visitors cannot call any of them
revoke execute on function
  public.check_new_user(), public.handle_new_user(), public.log_change(), public.set_updated_at()
  from public, anon, authenticated;
revoke execute on function
  public.approve_user(uuid), public.reject_user(uuid),
  public.set_user_active(uuid, boolean), public.set_user_role(uuid, text, text),
  public.update_invite_code(text), public.admin_stats(), public.log_admin_action(text, uuid),
  public.is_admin(), public.is_approved(), public.owns_household(uuid)
  from public, anon;
grant execute on function
  public.approve_user(uuid), public.reject_user(uuid),
  public.set_user_active(uuid, boolean), public.set_user_role(uuid, text, text),
  public.update_invite_code(text), public.admin_stats(), public.log_admin_action(text, uuid),
  public.is_admin(), public.is_approved(), public.owns_household(uuid)
  to authenticated;
grant execute on function public.ping() to anon;


-- ---------------------------------------------------------------------
-- 6. COMMUNITY FEATURES (same as migrations/004_community.sql)
-- ---------------------------------------------------------------------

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

-- =====================================================================
--  AFTER RUNNING THIS FILE:
--  1. Change the neighbourhood code (replace MY-NEW-CODE):
--       update public.app_settings set invite_code = 'MY-NEW-CODE' where id = 1;
--
--  2. After your dad registers on the website, make him the first admin
--     (replace the number with his mobile — include 91, no spaces or +):
--       update public.profiles
--          set role = 'admin', status = 'approved', approved_at = now()
--        where mobile = '919876543210';
-- =====================================================================

-- =====================================================================
--  "MAKE ADMIN" PASSWORD: making someone admin (or removing admin rights)
--  needs this extra password. Set or change it (replace NEW-PASSWORD):
--    update public.app_settings
--       set admin_code_hash = extensions.crypt('NEW-PASSWORD', extensions.gen_salt('bf'))
--     where id = 1;
-- =====================================================================


-- ---------------------------------------------------------------------
-- 7. STRONGER SECURITY (same as migrations/005_security.sql)
-- ---------------------------------------------------------------------
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------
-- Private area: not reachable through the website's data connection at all
-- ---------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.owners (
  user_id       uuid primary key references public.profiles(id) on delete cascade,
  passcode_hash text,
  created_at    timestamptz not null default now()
);

create table if not exists private.owner_log (
  id         bigint generated always as identity primary key,
  owner_id   uuid,
  action     text not null,
  detail     text,
  created_at timestamptz not null default now()
);

create table if not exists private.settings (
  id                   int primary key default 1 check (id = 1),
  export_password_hash text,
  updated_at           timestamptz not null default now()
);
insert into private.settings (id) values (1) on conflict do nothing;

-- Wrong password tries (owner console and Excel password), to lock out guessing
create table if not exists private.attempts (
  id         bigint generated always as identity primary key,
  user_id    uuid not null,
  kind       text not null check (kind in ('owner', 'export')),
  ok         boolean not null,
  created_at timestamptz not null default now()
);
create index if not exists attempts_lookup on private.attempts (user_id, kind, created_at desc);

revoke all on all tables in schema private from public, anon, authenticated;

create or replace function private.is_owner_id(p uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.owners o where o.user_id = p);
$$;

-- ---------------------------------------------------------------------
-- D. Maintenance mode
-- ---------------------------------------------------------------------
alter table public.app_settings add column if not exists maintenance boolean not null default false;

-- Is the app open for the person asking? (always true for the owner)
create or replace function public.app_open()
returns boolean language sql stable security definer set search_path = '' as $$
  select not coalesce((select s.maintenance from public.app_settings s where s.id = 1), false)
      or private.is_owner_id(auth.uid());
$$;

-- The two main checks now also respect maintenance mode, so while the app is
-- closed the database itself refuses everyone except the owner
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.app_open() and exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin'
      and p.status = 'approved' and p.is_active
  );
$$;

create or replace function public.is_approved()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.app_open() and exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.status = 'approved' and p.is_active
  );
$$;

-- ---------------------------------------------------------------------
-- A. One-time invite codes
-- ---------------------------------------------------------------------
create table if not exists public.invites (
  id          uuid primary key default gen_random_uuid(),
  code_hash   text not null unique,
  code_hint   text not null,
  label       text not null check (char_length(label) between 2 and 80),
  mobile      text not null check (public.is_valid_mobile(mobile)),
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  used_at     timestamptz,
  used_by     uuid,
  revoked_at  timestamptz
);
create index if not exists invites_created_idx on public.invites (created_at desc);

alter table public.invites enable row level security;
revoke all on public.invites from anon, authenticated;
drop policy if exists "invites_admin_read" on public.invites;
create policy "invites_admin_read" on public.invites for select to authenticated using (public.is_admin());
-- Admins can see the list, but never the scrambled code
grant select (id, code_hint, label, mobile, created_by, created_at, expires_at, used_at, used_by, revoked_at)
  on public.invites to authenticated;

create or replace function private.invite_hash(p_code text)
returns text language sql immutable set search_path = '' as $$
  select encode(extensions.digest(upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')), 'sha256'), 'hex');
$$;

-- Admin makes a code for one family. The plain code is shown ONCE and never stored.
create or replace function public.create_invite(p_label text, p_mobile text, p_hours int default 48)
returns table (code text, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  v_alpha constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_bytes bytea;
  v_raw   text := '';
  v_code  text;
  v_exp   timestamptz;
  i       int;
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  if char_length(coalesce(trim(p_label), '')) < 2 then raise exception 'LABEL_REQUIRED'; end if;
  if not public.is_valid_mobile(coalesce(p_mobile, '')) then raise exception 'INVALID_MOBILE'; end if;
  if p_hours is null or p_hours < 1 or p_hours > 168 then raise exception 'INVALID_HOURS'; end if;
  if exists (select 1 from public.profiles where mobile = p_mobile) then raise exception 'ALREADY_REGISTERED'; end if;
  if (select count(*) from public.invites
       where used_at is null and revoked_at is null and invites.expires_at > now()) >= 100 then
    raise exception 'TOO_MANY_INVITES';
  end if;

  -- An older unused code for the same number stops working
  update public.invites set revoked_at = now()
   where mobile = p_mobile and used_at is null and revoked_at is null;

  v_bytes := extensions.gen_random_bytes(8);
  for i in 0..7 loop
    v_raw := v_raw || substr(v_alpha, (get_byte(v_bytes, i) % 31) + 1, 1);
  end loop;
  v_code := 'PC-' || substr(v_raw, 1, 4) || '-' || substr(v_raw, 5, 4);
  v_exp := now() + make_interval(hours => p_hours);

  insert into public.invites (code_hash, code_hint, label, mobile, created_by, expires_at)
  values (private.invite_hash(v_code), '••' || right(v_raw, 2), trim(p_label), p_mobile, auth.uid(), v_exp);

  insert into public.audit_logs (actor_id, action, table_name, record_id)
  values (auth.uid(), 'create_invite', 'invites', null);

  return query select v_code, v_exp;
end;
$$;

create or replace function public.revoke_invite(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  update public.invites set revoked_at = now() where id = p_id and used_at is null and revoked_at is null;
end;
$$;

-- Registration check: the code must be real, unused, not expired, not cancelled,
-- and made for THIS mobile number. It is used up in the same step.
create or replace function public.check_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_mobile text;
  v_invite uuid;
begin
  if coalesce((select s.maintenance from public.app_settings s where s.id = 1), false) then
    raise exception 'MAINTENANCE';
  end if;

  v_mobile := coalesce(new.raw_user_meta_data ->> 'mobile', '');
  if not public.is_valid_mobile(v_mobile) or split_part(coalesce(new.email, ''), '@', 1) <> v_mobile then
    raise exception 'INVALID_SIGNUP';
  end if;

  if coalesce((new.raw_user_meta_data ->> 'consent')::boolean, false) is not true then
    raise exception 'CONSENT_REQUIRED';
  end if;

  select i.id into v_invite
    from public.invites i
   where i.code_hash = private.invite_hash(new.raw_user_meta_data ->> 'invite_code')
     and i.mobile = v_mobile
     and i.used_at is null and i.revoked_at is null and i.expires_at > now()
   for update;
  if v_invite is null then raise exception 'INVALID_INVITE_CODE'; end if;

  update public.invites set used_at = now(), used_by = new.id where id = v_invite;

  new.raw_user_meta_data := new.raw_user_meta_data - 'invite_code';
  return new;
end;
$$;

-- The old shared code is switched off for good (replaced by a random value nobody knows)
update public.app_settings set invite_code = encode(extensions.gen_random_bytes(24), 'hex') where id = 1;
revoke execute on function public.update_invite_code(text) from authenticated;

-- ---------------------------------------------------------------------
-- E. Admins can never change the owner's account
-- ---------------------------------------------------------------------
create or replace function public.approve_user(target uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  if private.is_owner_id(target) then raise exception 'PROTECTED_ACCOUNT'; end if;
  update public.profiles
     set status = 'approved', is_active = true,
         approved_by = auth.uid(), approved_at = now()
   where id = target;
  insert into public.audit_logs (actor_id, action, table_name, record_id)
  values (auth.uid(), 'approve_user', 'profiles', target);
end;
$$;

create or replace function public.reject_user(target uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  if target = auth.uid() then raise exception 'CANNOT_CHANGE_SELF'; end if;
  if private.is_owner_id(target) then raise exception 'PROTECTED_ACCOUNT'; end if;
  if not exists (select 1 from public.profiles where id = target and status = 'pending') then
    raise exception 'NOT_PENDING';
  end if;
  update public.profiles set status = 'rejected', is_active = false where id = target;
  insert into public.audit_logs (actor_id, action, table_name, record_id)
  values (auth.uid(), 'reject_user', 'profiles', target);
end;
$$;

create or replace function public.set_user_active(target uuid, active boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  if target = auth.uid() then raise exception 'CANNOT_CHANGE_SELF'; end if;
  if private.is_owner_id(target) then raise exception 'PROTECTED_ACCOUNT'; end if;
  update public.profiles set is_active = active where id = target;
  insert into public.audit_logs (actor_id, action, table_name, record_id)
  values (auth.uid(), case when active then 'activate_user' else 'deactivate_user' end, 'profiles', target);
end;
$$;

create or replace function public.set_user_role(target uuid, new_role text, admin_code text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_hash text;
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  if target = auth.uid() then raise exception 'CANNOT_CHANGE_SELF'; end if;
  if private.is_owner_id(target) then raise exception 'PROTECTED_ACCOUNT'; end if;
  if new_role not in ('resident', 'admin') then raise exception 'INVALID_ROLE'; end if;

  select admin_code_hash into v_hash from public.app_settings where id = 1;
  if v_hash is null then raise exception 'ADMIN_CODE_NOT_SET'; end if;
  if admin_code is null or extensions.crypt(admin_code, v_hash) <> v_hash then
    raise exception 'WRONG_ADMIN_CODE';
  end if;

  update public.profiles set role = new_role where id = target;
  insert into public.audit_logs (actor_id, action, table_name, record_id)
  values (auth.uid(), 'set_role_' || new_role, 'profiles', target);
end;
$$;

-- Extra safety net: nobody logged in (other than the owner) can edit the owner's profile row
create or replace function private.protect_owner_row()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and auth.uid() <> old.id and private.is_owner_id(old.id) then
    raise exception 'PROTECTED_ACCOUNT';
  end if;
  return new;
end;
$$;
drop trigger if exists protect_owner_row on public.profiles;
create trigger protect_owner_row before update on public.profiles
  for each row execute function private.protect_owner_row();

-- ---------------------------------------------------------------------
-- B + C. Owner functions — callable ONLY by the server with the secret key
-- ---------------------------------------------------------------------
create or replace function public.sys_is_owner(p uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_owner_id(p);
$$;

create or replace function public.sys_owner_ids()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select user_id from private.owners;
$$;

create or replace function public.sys_owner_log(p_owner uuid, p_action text, p_detail text default null)
returns void language sql security definer set search_path = '' as $$
  insert into private.owner_log (owner_id, action, detail) values (p_owner, left(p_action, 60), left(p_detail, 300));
$$;

create or replace function public.sys_owner_logs(p_limit int default 100)
returns table (action text, detail text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select l.action, l.detail, l.created_at from private.owner_log l order by l.created_at desc limit least(p_limit, 500);
$$;

-- How many wrong tries in the last N minutes (resets after a correct one)
create or replace function private.recent_failures(p_user uuid, p_kind text, p_minutes int)
returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from private.attempts a
   where a.user_id = p_user and a.kind = p_kind and not a.ok
     and a.created_at > now() - make_interval(mins => p_minutes)
     and a.created_at > coalesce((select max(b.created_at) from private.attempts b
                                   where b.user_id = p_user and b.kind = p_kind and b.ok), '-infinity');
$$;

-- 'ok' | 'wrong' | 'locked' | 'not_owner' | 'not_set'
create or replace function public.sys_owner_check(p_owner uuid, p_code text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_hash text;
begin
  select passcode_hash into v_hash from private.owners where user_id = p_owner;
  if not found then return 'not_owner'; end if;
  if v_hash is null then return 'not_set'; end if;
  if private.recent_failures(p_owner, 'owner', 15) >= 5 then return 'locked'; end if;
  if p_code is not null and extensions.crypt(p_code, v_hash) = v_hash then
    insert into private.attempts (user_id, kind, ok) values (p_owner, 'owner', true);
    return 'ok';
  end if;
  insert into private.attempts (user_id, kind, ok) values (p_owner, 'owner', false);
  insert into private.owner_log (owner_id, action, detail) values (p_owner, 'wrong_passcode', null);
  return case when private.recent_failures(p_owner, 'owner', 15) >= 5 then 'locked' else 'wrong' end;
end;
$$;

create or replace function public.sys_owner_state(p_owner uuid)
returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'is_owner', exists (select 1 from private.owners where user_id = p_owner),
    'has_passcode', exists (select 1 from private.owners where user_id = p_owner and passcode_hash is not null),
    'locked', private.recent_failures(p_owner, 'owner', 15) >= 5,
    'export_password_set', (select export_password_hash is not null from private.settings where id = 1),
    'maintenance', coalesce((select maintenance from public.app_settings where id = 1), false)
  );
$$;

-- First time: set the passcode. Later: must give the current one to change it.
create or replace function public.sys_owner_set_passcode(p_owner uuid, p_new text, p_current text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare v_hash text;
begin
  select passcode_hash into v_hash from private.owners where user_id = p_owner;
  if not found then return 'not_owner'; end if;
  if char_length(coalesce(p_new, '')) < 10 then return 'too_short'; end if;
  if v_hash is not null then
    if public.sys_owner_check(p_owner, p_current) <> 'ok' then return 'wrong'; end if;
  end if;
  update private.owners set passcode_hash = extensions.crypt(p_new, extensions.gen_salt('bf', 10)) where user_id = p_owner;
  insert into private.owner_log (owner_id, action) values (p_owner, case when v_hash is null then 'passcode_set' else 'passcode_changed' end);
  return 'ok';
end;
$$;

create or replace function public.sys_set_export_password(p_owner uuid, p_password text)
returns text language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_owner_id(p_owner) then return 'not_owner'; end if;
  if p_password is null then
    update private.settings set export_password_hash = null, updated_at = now() where id = 1;
    insert into private.owner_log (owner_id, action) values (p_owner, 'export_turned_off');
    return 'ok';
  end if;
  if char_length(p_password) < 8 then return 'too_short'; end if;
  update private.settings set export_password_hash = extensions.crypt(p_password, extensions.gen_salt('bf', 10)), updated_at = now() where id = 1;
  insert into private.owner_log (owner_id, action) values (p_owner, 'export_password_set');
  return 'ok';
end;
$$;

-- 'ok' | 'wrong' | 'locked' | 'not_set'   (5 wrong tries = locked for 30 minutes)
create or replace function public.sys_check_export_password(p_user uuid, p_password text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_hash text;
begin
  select export_password_hash into v_hash from private.settings where id = 1;
  if v_hash is null then return 'not_set'; end if;
  if private.recent_failures(p_user, 'export', 30) >= 5 then return 'locked'; end if;
  if p_password is not null and extensions.crypt(p_password, v_hash) = v_hash then
    insert into private.attempts (user_id, kind, ok) values (p_user, 'export', true);
    return 'ok';
  end if;
  insert into private.attempts (user_id, kind, ok) values (p_user, 'export', false);
  return case when private.recent_failures(p_user, 'export', 30) >= 5 then 'locked' else 'wrong' end;
end;
$$;

create or replace function public.sys_set_maintenance(p_owner uuid, p_on boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_owner_id(p_owner) then raise exception 'NOT_ALLOWED'; end if;
  update public.app_settings set maintenance = p_on, updated_at = now() where id = 1;
  insert into private.owner_log (owner_id, action) values (p_owner, case when p_on then 'app_closed' else 'app_opened' end);
end;
$$;

create or replace function public.sys_revoke_all_invites(p_owner uuid)
returns int language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not private.is_owner_id(p_owner) then raise exception 'NOT_ALLOWED'; end if;
  update public.invites set revoked_at = now() where used_at is null and revoked_at is null;
  get diagnostics n = row_count;
  insert into private.owner_log (owner_id, action, detail) values (p_owner, 'invites_cancelled', n::text);
  return n;
end;
$$;

-- ---------------------------------------------------------------------
-- Who can call what
-- ---------------------------------------------------------------------
revoke execute on all functions in schema private from public, anon, authenticated;

revoke execute on function
  public.sys_is_owner(uuid), public.sys_owner_ids(), public.sys_owner_log(uuid, text, text),
  public.sys_owner_logs(int), public.sys_owner_check(uuid, text), public.sys_owner_state(uuid),
  public.sys_owner_set_passcode(uuid, text, text), public.sys_set_export_password(uuid, text),
  public.sys_check_export_password(uuid, text), public.sys_set_maintenance(uuid, boolean),
  public.sys_revoke_all_invites(uuid)
  from public, anon, authenticated;
grant execute on function
  public.sys_is_owner(uuid), public.sys_owner_ids(), public.sys_owner_log(uuid, text, text),
  public.sys_owner_logs(int), public.sys_owner_check(uuid, text), public.sys_owner_state(uuid),
  public.sys_owner_set_passcode(uuid, text, text), public.sys_set_export_password(uuid, text),
  public.sys_check_export_password(uuid, text), public.sys_set_maintenance(uuid, boolean),
  public.sys_revoke_all_invites(uuid)
  to service_role;

revoke execute on function public.create_invite(text, text, int), public.revoke_invite(uuid), public.app_open()
  from public, anon;
grant execute on function public.create_invite(text, text, int), public.revoke_invite(uuid), public.app_open()
  to authenticated;

-- ---------------------------------------------------------------------
-- LAST STEP (run separately, once): make YOUR account the owner.
-- Replace the number with your own login number (country code + number, digits only):
--
--   insert into private.owners (user_id)
--   select id from public.profiles where mobile = '91XXXXXXXXXX'
--   on conflict do nothing;
--
-- Then open  https://<your-site>/owner  while logged in, and set your owner passcode.
-- ---------------------------------------------------------------------


-- ---------------------------------------------------------------------
-- 8. ONLY THE OWNER MAKES ADMINS (same as migrations/006_owner_only_admins.sql)
-- ---------------------------------------------------------------------
-- Admins can no longer call the "make admin / remove admin" function at all
revoke execute on function public.set_user_role(uuid, text, text) from public, anon, authenticated;

create or replace function public.set_user_active(target uuid, active boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  if target = auth.uid() then raise exception 'CANNOT_CHANGE_SELF'; end if;
  if private.is_owner_id(target)
     or exists (select 1 from public.profiles where id = target and role = 'admin') then
    raise exception 'PROTECTED_ACCOUNT';
  end if;
  update public.profiles set is_active = active where id = target;
  insert into public.audit_logs (actor_id, action, table_name, record_id)
  values (auth.uid(), case when active then 'activate_user' else 'deactivate_user' end, 'profiles', target);
end;
$$;

create or replace function public.reject_user(target uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  if target = auth.uid() then raise exception 'CANNOT_CHANGE_SELF'; end if;
  if private.is_owner_id(target)
     or exists (select 1 from public.profiles where id = target and role = 'admin') then
    raise exception 'PROTECTED_ACCOUNT';
  end if;
  if not exists (select 1 from public.profiles where id = target and status = 'pending') then
    raise exception 'NOT_PENDING';
  end if;
  update public.profiles set status = 'rejected', is_active = false where id = target;
  insert into public.audit_logs (actor_id, action, table_name, record_id)
  values (auth.uid(), 'reject_user', 'profiles', target);
end;
$$;

-- Safety net: a logged-in person can never change anyone's role (only the server, for the owner)
create or replace function private.protect_owner_row()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    if new.role is distinct from old.role then raise exception 'PROTECTED_ACCOUNT'; end if;
    if auth.uid() <> old.id and private.is_owner_id(old.id) then raise exception 'PROTECTED_ACCOUNT'; end if;
  end if;
  return new;
end;
$$;
revoke execute on all functions in schema private from public, anon, authenticated;


-- ---------------------------------------------------------------------
-- 9. FORGOT PASSWORD BY EMAIL CODE (same as migrations/007_email_recovery.sql)
-- ---------------------------------------------------------------------
create table if not exists private.recovery_emails (
  user_id     uuid primary key references public.profiles(id) on delete cascade,
  email       text not null check (char_length(email) between 5 and 120),
  verified_at timestamptz not null default now()
);

create table if not exists private.email_codes (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  purpose    text not null check (purpose in ('verify', 'reset')),
  email      text not null,
  code_hash  text not null,
  attempts   int not null default 0,
  expires_at timestamptz not null,
  used_at    timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists email_codes_lookup on private.email_codes (user_id, purpose, created_at desc);

alter table private.recovery_emails enable row level security;
alter table private.email_codes enable row level security;
revoke all on private.recovery_emails, private.email_codes from public, anon, authenticated;

create or replace function private.code_hash(p_user uuid, p_code text)
returns text language sql immutable set search_path = '' as $$
  select encode(extensions.digest(p_user::text || ':' || coalesce(p_code, ''), 'sha256'), 'hex');
$$;

-- Makes a new 6-digit code. Returns the code, or 'rate_limited' (max 3 per hour).
create or replace function public.sys_email_code_create(p_user uuid, p_purpose text, p_email text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_code text;
  v_num  bigint;
begin
  if (select count(*) from private.email_codes
       where user_id = p_user and purpose = p_purpose and created_at > now() - interval '1 hour') >= 3 then
    return 'rate_limited';
  end if;
  -- older unused codes stop working
  update private.email_codes set used_at = now()
   where user_id = p_user and purpose = p_purpose and used_at is null;
  v_num := ('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint;
  v_code := lpad((v_num % 1000000)::text, 6, '0');
  insert into private.email_codes (user_id, purpose, email, code_hash, expires_at)
  values (p_user, p_purpose, lower(trim(p_email)), private.code_hash(p_user, v_code), now() + interval '10 minutes');
  return v_code;
end;
$$;

-- Checks a code. Returns json {status: ok|wrong|expired|locked|none, email}
create or replace function public.sys_email_code_check(p_user uuid, p_purpose text, p_code text)
returns json language plpgsql security definer set search_path = '' as $$
declare
  r private.email_codes;
begin
  select * into r from private.email_codes
   where user_id = p_user and purpose = p_purpose and used_at is null
   order by created_at desc limit 1
   for update;
  if not found then return json_build_object('status', 'none'); end if;
  if r.expires_at < now() then
    update private.email_codes set used_at = now() where id = r.id;
    return json_build_object('status', 'expired');
  end if;
  if r.code_hash = private.code_hash(p_user, trim(coalesce(p_code, ''))) then
    update private.email_codes set used_at = now() where id = r.id;
    return json_build_object('status', 'ok', 'email', r.email);
  end if;
  update private.email_codes set attempts = attempts + 1,
         used_at = case when attempts + 1 >= 5 then now() else null end
   where id = r.id;
  return json_build_object('status', case when r.attempts + 1 >= 5 then 'locked' else 'wrong' end);
end;
$$;

create or replace function public.sys_recovery_email_set(p_user uuid, p_email text)
returns void language sql security definer set search_path = '' as $$
  insert into private.recovery_emails (user_id, email, verified_at) values (p_user, lower(trim(p_email)), now())
  on conflict (user_id) do update set email = excluded.email, verified_at = now();
$$;

create or replace function public.sys_recovery_email_get(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select email from private.recovery_emails where user_id = p_user;
$$;

create or replace function public.sys_recovery_email_remove(p_user uuid)
returns void language sql security definer set search_path = '' as $$
  delete from private.recovery_emails where user_id = p_user;
$$;

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function
  public.sys_email_code_create(uuid, text, text), public.sys_email_code_check(uuid, text, text),
  public.sys_recovery_email_set(uuid, text), public.sys_recovery_email_get(uuid), public.sys_recovery_email_remove(uuid)
  from public, anon, authenticated;
grant execute on function
  public.sys_email_code_create(uuid, text, text), public.sys_email_code_check(uuid, text, text),
  public.sys_recovery_email_set(uuid, text), public.sys_recovery_email_get(uuid), public.sys_recovery_email_remove(uuid)
  to service_role;

-- =====================================================================
-- 10. DASHBOARD NEWS BAR, PHOTOS/PDFs, BLOOD REQUESTS (same as migrations/008_dashboard_news.sql)
-- =====================================================================
-- =====================================================================
--  008: Dashboard news bar, photos/PDFs on posts, blood requests
--   - Posts get a type: News / Announcement / Urgent / Blood needed
--   - Admins can add up to 4 photos or PDFs to a post (private storage,
--     only approved members can open them, through short-lived links)
--   - Residents can ask for blood. Only admins see the request. After an
--     admin calls and checks, it is shared with everyone as "Blood needed".
--  Run ONCE in Supabase > SQL Editor.
-- =====================================================================

-- A. Post type, files, and how long it stays on the moving bar -----------
-- (public so the check can run for the admin who posts; it only looks at the list it is given)
create or replace function public.valid_post_files(f jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(f) = 'array'
     and jsonb_array_length(f) <= 4
     and not exists (
       select 1 from jsonb_array_elements(f) e
        where jsonb_typeof(e) <> 'object'
           or coalesce(e ->> 'path', '') !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$'
           or coalesce(e ->> 'type', '') not in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')
           or char_length(coalesce(e ->> 'name', '')) not between 1 and 120
     );
$$;

alter table public.announcements add column if not exists kind text not null default 'news';
alter table public.announcements add column if not exists files jsonb not null default '[]'::jsonb;
alter table public.announcements add column if not exists show_until date;
alter table public.announcements drop constraint if exists announcements_kind_check;
alter table public.announcements add constraint announcements_kind_check
  check (kind in ('news', 'announcement', 'urgent', 'blood'));
alter table public.announcements drop constraint if exists announcements_files_check;
alter table public.announcements add constraint announcements_files_check check (public.valid_post_files(files));

-- B. Blood requests (a family asks, admins check and share) --------------
create table if not exists public.blood_requests (
  id              uuid primary key default gen_random_uuid(),
  household_id    uuid not null references public.households(id) on delete cascade,
  created_by      uuid default auth.uid() references public.profiles(id) on delete set null,
  patient_name    text not null check (char_length(patient_name) between 2 and 80),
  blood_group     text not null check (blood_group in ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
  units           int  not null default 1 check (units between 1 and 20),
  hospital        text not null check (char_length(hospital) between 2 and 150),
  needed_on       date not null,
  contact_phone   text not null check (public.is_valid_mobile(contact_phone)),
  note            text check (char_length(note) <= 500),
  status          text not null default 'pending' check (status in ('pending', 'shared', 'declined', 'closed')),
  admin_note      text check (char_length(admin_note) <= 500),
  announcement_id uuid references public.announcements(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists blood_requests_status_idx on public.blood_requests (status, created_at desc);

alter table public.blood_requests enable row level security;
revoke all on public.blood_requests from anon;

drop policy if exists "blood_read" on public.blood_requests;
drop policy if exists "blood_create" on public.blood_requests;
drop policy if exists "blood_admin_update" on public.blood_requests;
drop policy if exists "blood_admin_delete" on public.blood_requests;
create policy "blood_read" on public.blood_requests for select to authenticated
  using (public.owns_household(household_id) or public.is_admin());
create policy "blood_create" on public.blood_requests for insert to authenticated
  with check (public.owns_household(household_id) and created_by = auth.uid() and status = 'pending');
create policy "blood_admin_update" on public.blood_requests for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "blood_admin_delete" on public.blood_requests for delete to authenticated using (public.is_admin());
revoke insert, update on public.blood_requests from authenticated;
grant select, delete on public.blood_requests to authenticated;
grant insert (household_id, patient_name, blood_group, units, hospital, needed_on, contact_phone, note)
  on public.blood_requests to authenticated;
grant update (status, admin_note, announcement_id) on public.blood_requests to authenticated;

drop trigger if exists blood_requests_updated_at on public.blood_requests;
create trigger blood_requests_updated_at before update on public.blood_requests
  for each row execute function public.set_updated_at();
drop trigger if exists audit_blood_requests on public.blood_requests;
create trigger audit_blood_requests after insert or update or delete on public.blood_requests
  for each row execute function public.log_change();

-- C. Private file storage for post photos / PDFs -------------------------
--  No access rules are added on purpose: only the server (secret key) can
--  read or write. The app checks the person is an approved member first.
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('news-files', 'news-files', false, 5242880,
            array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
    on conflict (id) do update
      set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
  end if;
end;
$$;

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.valid_post_files(jsonb) from public, anon;
grant execute on function public.valid_post_files(jsonb) to authenticated;

-- =====================================================================
-- 11. SHARED REGISTRATION CODE (same as migrations/009_shared_code.sql)
-- =====================================================================
-- =====================================================================
--  009: Shared registration code (for the first big sign-up of ~500 families)
--   - The OWNER turns it on in the owner console and picks how many days
--     it works. The app makes a random code, e.g. PZ-7K3M-Q9TZ.
--   - Admins see it on the Invite page to share on WhatsApp.
--   - Personal one-time codes keep working at the same time.
--   - Every new account still waits for admin approval.
--   - The owner can turn it off (or make a new one) at any time.
--  Run ONCE in Supabase > SQL Editor.
-- =====================================================================

alter table private.settings add column if not exists shared_code  text;
alter table private.settings add column if not exists shared_until timestamptz;
alter table private.settings add column if not exists shared_uses  int not null default 0;

-- Is this the shared code, and is it still switched on? (spaces, dashes and small letters don't matter)
create or replace function private.shared_code_ok(p_code text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select s.shared_code is not null
       and s.shared_until > now()
       and private.invite_hash(s.shared_code) = private.invite_hash(p_code)
      from private.settings s where s.id = 1
  ), false);
$$;

-- Registration check: a personal code for this number, OR the shared code while it is on
create or replace function public.check_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_mobile text;
  v_invite uuid;
  v_code   text;
begin
  if coalesce((select s.maintenance from public.app_settings s where s.id = 1), false) then
    raise exception 'MAINTENANCE';
  end if;

  v_mobile := coalesce(new.raw_user_meta_data ->> 'mobile', '');
  if not public.is_valid_mobile(v_mobile) or split_part(coalesce(new.email, ''), '@', 1) <> v_mobile then
    raise exception 'INVALID_SIGNUP';
  end if;

  if coalesce((new.raw_user_meta_data ->> 'consent')::boolean, false) is not true then
    raise exception 'CONSENT_REQUIRED';
  end if;

  v_code := new.raw_user_meta_data ->> 'invite_code';
  if coalesce(v_code, '') = '' then raise exception 'INVALID_INVITE_CODE'; end if;

  select i.id into v_invite
    from public.invites i
   where i.code_hash = private.invite_hash(v_code)
     and i.mobile = v_mobile
     and i.used_at is null and i.revoked_at is null and i.expires_at > now()
   for update;

  if v_invite is not null then
    update public.invites set used_at = now(), used_by = new.id where id = v_invite;
  elsif private.shared_code_ok(v_code) then
    update private.settings set shared_uses = shared_uses + 1 where id = 1;
  else
    raise exception 'INVALID_INVITE_CODE';
  end if;

  new.raw_user_meta_data := new.raw_user_meta_data - 'invite_code';
  return new;
end;
$$;

-- Owner: turn the shared code on (a NEW random code every time) for 1-90 days
create or replace function public.sys_shared_code_on(p_owner uuid, p_days int)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_raw  text;
  v_code text;
begin
  if not exists (select 1 from private.owners where user_id = p_owner) then return 'not_owner'; end if;
  if p_days is null or p_days < 1 or p_days > 90 then return 'bad_days'; end if;
  -- 8 letters/numbers without look-alikes (no 0/O, 1/I/L)
  select string_agg(substr('23456789ABCDEFGHJKMNPQRSTUVWXYZ', 1 + (get_byte(b, i) % 31), 1), '' order by i)
    into v_raw
    from (select extensions.gen_random_bytes(8) as b) x, generate_series(0, 7) as i;
  v_code := 'PZ-' || substr(v_raw, 1, 4) || '-' || substr(v_raw, 5, 4);
  update private.settings
     set shared_code = v_code, shared_until = now() + make_interval(days => p_days), shared_uses = 0, updated_at = now()
   where id = 1;
  insert into private.owner_log (owner_id, action, detail) values (p_owner, 'shared_code_on', p_days || ' days');
  return v_code;
end;
$$;

-- Owner: turn it off (the code stops working straight away)
create or replace function public.sys_shared_code_off(p_owner uuid)
returns text language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from private.owners where user_id = p_owner) then return 'not_owner'; end if;
  update private.settings set shared_code = null, shared_until = null, updated_at = now() where id = 1;
  insert into private.owner_log (owner_id, action) values (p_owner, 'shared_code_off');
  return 'ok';
end;
$$;

-- The current shared code (only while it is on). The server shows it to admins and the owner.
create or replace function public.sys_shared_code_get()
returns json language sql stable security definer set search_path = '' as $$
  select case when s.shared_code is not null and s.shared_until > now()
    then json_build_object('code', s.shared_code, 'until', s.shared_until, 'uses', s.shared_uses)
    else null end
    from private.settings s where s.id = 1;
$$;

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.sys_shared_code_on(uuid, int), public.sys_shared_code_off(uuid), public.sys_shared_code_get()
  from public, anon, authenticated;
grant execute on function public.sys_shared_code_on(uuid, int), public.sys_shared_code_off(uuid), public.sys_shared_code_get()
  to service_role;

-- =====================================================================
-- 12. SHARED CODE WITH NO END DATE (same as migrations/010_shared_code_no_end.sql)
-- =====================================================================
-- =====================================================================
--  010: Shared code can stay on with NO end date ("until I turn it off").
--   p_days = 0  -> works until the owner turns it off or makes a new one.
--  Run ONCE in Supabase > SQL Editor.
-- =====================================================================

create or replace function public.sys_shared_code_on(p_owner uuid, p_days int)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_raw  text;
  v_code text;
begin
  if not exists (select 1 from private.owners where user_id = p_owner) then return 'not_owner'; end if;
  if p_days is null or p_days < 0 or p_days > 90 then return 'bad_days'; end if;
  -- 8 letters/numbers without look-alikes (no 0/O, 1/I/L)
  select string_agg(substr('23456789ABCDEFGHJKMNPQRSTUVWXYZ', 1 + (get_byte(b, i) % 31), 1), '' order by i)
    into v_raw
    from (select extensions.gen_random_bytes(8) as b) x, generate_series(0, 7) as i;
  v_code := 'PZ-' || substr(v_raw, 1, 4) || '-' || substr(v_raw, 5, 4);
  update private.settings
     set shared_code = v_code,
         shared_until = case when p_days = 0 then 'infinity'::timestamptz else now() + make_interval(days => p_days) end,
         shared_uses = 0, updated_at = now()
   where id = 1;
  insert into private.owner_log (owner_id, action, detail)
  values (p_owner, 'shared_code_on', case when p_days = 0 then 'no end date' else p_days || ' days' end);
  return v_code;
end;
$$;

-- The current shared code (only while it is on). "until" is null when there is no end date.
create or replace function public.sys_shared_code_get()
returns json language sql stable security definer set search_path = '' as $$
  select case when s.shared_code is not null and s.shared_until > now()
    then json_build_object('code', s.shared_code,
                           'until', case when s.shared_until = 'infinity' then null else s.shared_until end,
                           'uses', s.shared_uses)
    else null end
    from private.settings s where s.id = 1;
$$;

revoke execute on function public.sys_shared_code_on(uuid, int), public.sys_shared_code_get() from public, anon, authenticated;
grant execute on function public.sys_shared_code_on(uuid, int), public.sys_shared_code_get() to service_role;

-- =====================================================================
-- 13. PJ CARE: PEOPLE DETAILS (same as migrations/011_people_details.sql)
-- =====================================================================
-- =====================================================================
--  011: PJ Care — people details
--   A. PJ codes: every person gets PJ-1001, PJ-1002 ... ; houses PJ-H-1001
--   B. Photo (everyone), ID proof (18+): type + last 4 digits + photo
--   C. Work: not working / in Kerala-India (local) / abroad (country + city)
--   D. A phone number can be used only ONCE (one account or one family member)
--   E. House number optional; ward from a fixed list
--   F. Photos / videos / files on "Report a problem"
--   G. Private storage for people photos and problem files
--  Run ONCE in Supabase > SQL Editor.
-- =====================================================================

-- A. PJ codes ------------------------------------------------------------
create sequence if not exists public.person_code_seq start 1001;

create or replace function public.next_person_code()
returns text language sql volatile security definer set search_path = '' as $$
  select 'PJ-' || nextval('public.person_code_seq')::text;
$$;

alter table public.members add column if not exists person_code text;
do $$
declare r record;
begin
  for r in select id from public.members where person_code is null order by created_at loop
    update public.members set person_code = public.next_person_code() where id = r.id;
  end loop;
end;
$$;
alter table public.members alter column person_code set default public.next_person_code();
alter table public.members alter column person_code set not null;
create unique index if not exists members_person_code_key on public.members (person_code);

-- Houses: PC-1001 -> PJ-H-1001 (and new houses get PJ-H-...)
update public.households set family_code = 'PJ-H-' || substr(family_code, 4) where family_code like 'PC-%';
alter table public.households alter column family_code set default ('PJ-H-' || nextval('public.family_code_seq'));

-- B + C. Photo, ID proof, work ---------------------------------------------
alter table public.members add column if not exists photo_path text;
alter table public.members add column if not exists id_type    text;
alter table public.members add column if not exists id_last4   text;
alter table public.members add column if not exists id_path    text;
alter table public.members add column if not exists work_status  text;
alter table public.members add column if not exists work_country text;
alter table public.members add column if not exists work_city    text;

alter table public.members drop constraint if exists members_photo_path_check;
alter table public.members add constraint members_photo_path_check
  check (photo_path is null or photo_path ~ ('^' || household_id::text || '/[0-9a-f-]{36}\.jpg$'));
alter table public.members drop constraint if exists members_id_path_check;
alter table public.members add constraint members_id_path_check
  check (id_path is null or id_path ~ ('^' || household_id::text || '/[0-9a-f-]{36}\.jpg$'));
alter table public.members drop constraint if exists members_id_check;
alter table public.members add constraint members_id_check check (
  (id_type is null and id_last4 is null)
  or (id_type in ('passport', 'licence', 'aadhaar') and coalesce(id_last4, '') ~ '^[0-9A-Z]{4}$')
);
alter table public.members drop constraint if exists members_work_check;
alter table public.members add constraint members_work_check check (
  (work_status is null and work_country is null and work_city is null)
  or (work_status = 'not_working' and work_country is null and work_city is null)
  or (work_status = 'local' and work_country is null and char_length(coalesce(work_city, '')) <= 60)
  or (work_status = 'abroad'
      and coalesce(work_country, '') in ('AE','SA','QA','OM','KW','BH','GB','US','CA','AU','NZ','IE','DE','SG','MY','MV','IT','CH')
      and char_length(coalesce(work_city, '')) between 2 and 60)
);
create index if not exists members_work_idx on public.members (work_status, work_country, lower(work_city));

-- Families can fill in only these columns. PJ code and the photo/ID file
-- locations are set by the server only (after it checks the upload).
revoke insert, update on public.members from authenticated;
grant insert (household_id, full_name, date_of_birth, gender, relation, mobile, occupation, notes,
              blood_group, is_volunteer, volunteer_skills, id_type, id_last4, work_status, work_country, work_city)
  on public.members to authenticated;
grant update (full_name, date_of_birth, gender, relation, mobile, occupation, notes,
              blood_group, is_volunteer, volunteer_skills, id_type, id_last4, work_status, work_country, work_city)
  on public.members to authenticated;
grant execute on function public.next_person_code() to authenticated;

-- D. One phone number = one person -------------------------------------------
create unique index if not exists members_mobile_key on public.members (mobile) where mobile is not null;

create or replace function private.check_member_mobile()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.mobile is not null and exists (
    select 1 from public.profiles p
     where p.mobile = new.mobile
       and p.id <> (select h.owner_id from public.households h where h.id = new.household_id)
  ) then
    raise exception 'MOBILE_TAKEN';
  end if;
  return new;
end;
$$;
drop trigger if exists members_mobile_once on public.members;
create trigger members_mobile_once before insert or update of mobile on public.members
  for each row execute function private.check_member_mobile();

-- Registration: refuse a number that is already a family member somewhere
create or replace function public.check_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_mobile text;
  v_invite uuid;
  v_code   text;
begin
  if coalesce((select s.maintenance from public.app_settings s where s.id = 1), false) then
    raise exception 'MAINTENANCE';
  end if;

  v_mobile := coalesce(new.raw_user_meta_data ->> 'mobile', '');
  if not public.is_valid_mobile(v_mobile) or split_part(coalesce(new.email, ''), '@', 1) <> v_mobile then
    raise exception 'INVALID_SIGNUP';
  end if;

  if exists (select 1 from public.members m where m.mobile = v_mobile) then
    raise exception 'MOBILE_TAKEN';
  end if;

  if coalesce((new.raw_user_meta_data ->> 'consent')::boolean, false) is not true then
    raise exception 'CONSENT_REQUIRED';
  end if;

  v_code := new.raw_user_meta_data ->> 'invite_code';
  if coalesce(v_code, '') = '' then raise exception 'INVALID_INVITE_CODE'; end if;

  select i.id into v_invite
    from public.invites i
   where i.code_hash = private.invite_hash(v_code)
     and i.mobile = v_mobile
     and i.used_at is null and i.revoked_at is null and i.expires_at > now()
   for update;

  if v_invite is not null then
    update public.invites set used_at = now(), used_by = new.id where id = v_invite;
  elsif private.shared_code_ok(v_code) then
    update private.settings set shared_uses = shared_uses + 1 where id = 1;
  else
    raise exception 'INVALID_INVITE_CODE';
  end if;

  new.raw_user_meta_data := new.raw_user_meta_data - 'invite_code';
  return new;
end;
$$;

-- E. House number optional, ward from the list (old houses keep their value until edited)
alter table public.households alter column house_number drop not null;
alter table public.households drop constraint if exists households_ward_check;
alter table public.households add constraint households_ward_check check (
  local_area is null or local_area in ('Pazhanchana', 'Mottammal', 'Muthra', 'Pazhayangadi', 'Changan',
                                       'Village', 'Kumicheel', 'Ellath', 'Mangode', '8/4 City')
) not valid;

-- F. Files on "Report a problem" (up to 3: photos, videos, PDF) ---------------
create or replace function public.valid_complaint_files(f jsonb, hid uuid)
returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(f) = 'array'
     and jsonb_array_length(f) <= 3
     and not exists (
       select 1 from jsonb_array_elements(f) e
        where jsonb_typeof(e) <> 'object'
           or coalesce(e ->> 'path', '') !~ ('^' || hid::text || '/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|pdf|mp4|mov|webm)$')
           or coalesce(e ->> 'type', '') not in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf',
                                                 'video/mp4', 'video/quicktime', 'video/webm')
           or char_length(coalesce(e ->> 'name', '')) not between 1 and 120
     );
$$;
revoke execute on function public.valid_complaint_files(jsonb, uuid) from public, anon;
grant execute on function public.valid_complaint_files(jsonb, uuid) to authenticated;

alter table public.complaints add column if not exists files jsonb not null default '[]'::jsonb;
alter table public.complaints drop constraint if exists complaints_files_check;
alter table public.complaints add constraint complaints_files_check check (public.valid_complaint_files(files, household_id));
grant insert (household_id, category, title, description, files) on public.complaints to authenticated;

-- G. Private storage (no access rules on purpose: only the server can read/write) ---
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('people-files', 'people-files', false, 3145728, array['image/jpeg'])
    on conflict (id) do update
      set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('complaint-files', 'complaint-files', false, 26214400,
            array['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'video/mp4', 'video/quicktime', 'video/webm'])
    on conflict (id) do update
      set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
  end if;
end;
$$;

revoke execute on all functions in schema private from public, anon, authenticated;

-- =====================================================================
-- 14. FIRST + LAST NAME, FACE CHECK (same as migrations/012_names_face_check.sql)
-- =====================================================================
-- =====================================================================
--  012: First + last name (as on passport / ID), and the face check result
--   - first_name / last_name for every person (full_name = both together)
--   - face_check: did the selfie match the face on the ID photo?
--       'match'    = same person (checked on the phone)
--       'mismatch' = didn't match after several tries: the admin must check
--     Set by the server only. face_score = how different (0 = same face).
--  Run ONCE in Supabase > SQL Editor.
-- =====================================================================

alter table public.members add column if not exists first_name text;
alter table public.members add column if not exists last_name  text;
alter table public.members add column if not exists face_check text;
alter table public.members add column if not exists face_score real;

alter table public.members drop constraint if exists members_names_check;
alter table public.members add constraint members_names_check check (
  (first_name is null or char_length(first_name) between 1 and 60)
  and (last_name is null or char_length(last_name) between 1 and 60)
);
alter table public.members drop constraint if exists members_face_check_check;
alter table public.members add constraint members_face_check_check check (
  face_check is null or face_check in ('match', 'mismatch')
);

-- Families can fill in their names; the face check is set by the server only
grant insert (first_name, last_name) on public.members to authenticated;
grant update (first_name, last_name) on public.members to authenticated;


-- =====================================================================
-- 15. NO ID DOCUMENTS (same as migrations/013_remove_id_documents.sql)
--   ID documents (Aadhaar / passport / licence) are not collected at all.
--   Removes the ID columns and the selfie-vs-ID check added above.
-- =====================================================================
alter table public.members drop constraint if exists members_id_check;
alter table public.members drop constraint if exists members_id_path_check;
alter table public.members drop constraint if exists members_face_check_check;
alter table public.members
  drop column if exists id_type,
  drop column if exists id_last4,
  drop column if exists id_path,
  drop column if exists face_check,
  drop column if exists face_score;


-- =====================================================================
-- 16. RECOVERY EMAILS: asked at registration, up to 2 per person
--     (same as migrations/014_recovery_emails.sql)
-- =====================================================================
do $$
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'private' and table_name = 'recovery_emails' and column_name = 'id') then
    alter table private.recovery_emails drop constraint if exists recovery_emails_pkey;
    alter table private.recovery_emails add column id bigint generated always as identity;
    alter table private.recovery_emails add constraint recovery_emails_pkey primary key (id);
  end if;
end $$;

alter table private.recovery_emails add column if not exists created_at timestamptz not null default now();
alter table private.recovery_emails alter column verified_at drop not null;
alter table private.recovery_emails alter column verified_at drop default;
create unique index if not exists recovery_emails_user_email on private.recovery_emails (user_id, email);
create index if not exists recovery_emails_user on private.recovery_emails (user_id);

-- All recovery emails of a person (oldest first)
create or replace function public.sys_recovery_emails(p_user uuid)
returns table (email text, confirmed boolean)
language sql stable security definer set search_path = '' as $$
  select r.email, r.verified_at is not null
    from private.recovery_emails r
   where r.user_id = p_user
   order by r.created_at, r.id;
$$;

-- Adds an email (max 2). p_confirmed = the person typed the code sent to it.
-- Returns 'ok', 'exists' (already there; marked confirmed if p_confirmed) or 'full'.
create or replace function public.sys_recovery_email_add(p_user uuid, p_email text, p_confirmed boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v text := lower(trim(p_email));
begin
  if v !~ '^[^\s@]+@[^\s@]+\.[a-z]{2,}$' or char_length(v) > 120 then
    raise exception 'BAD_EMAIL';
  end if;
  perform pg_advisory_xact_lock(hashtext('recovery:' || p_user::text));
  if exists (select 1 from private.recovery_emails where user_id = p_user and email = v) then
    if p_confirmed then
      update private.recovery_emails set verified_at = coalesce(verified_at, now()) where user_id = p_user and email = v;
    end if;
    return 'exists';
  end if;
  if (select count(*) from private.recovery_emails where user_id = p_user) >= 2 then
    return 'full';
  end if;
  insert into private.recovery_emails (user_id, email, verified_at)
  values (p_user, v, case when p_confirmed then now() end);
  return 'ok';
end;
$$;

-- Removes one email
create or replace function public.sys_recovery_email_drop(p_user uuid, p_email text)
returns void language sql security definer set search_path = '' as $$
  delete from private.recovery_emails where user_id = p_user and email = lower(trim(p_email));
$$;

-- Older functions, kept working until the new website version is live
create or replace function public.sys_recovery_email_set(p_user uuid, p_email text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from private.recovery_emails where user_id = p_user and email = lower(trim(p_email))) then
    update private.recovery_emails set verified_at = coalesce(verified_at, now())
     where user_id = p_user and email = lower(trim(p_email));
  else
    delete from private.recovery_emails where user_id = p_user;
    insert into private.recovery_emails (user_id, email, verified_at) values (p_user, lower(trim(p_email)), now());
  end if;
end;
$$;

create or replace function public.sys_recovery_email_get(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select email from private.recovery_emails
   where user_id = p_user and verified_at is not null
   order by created_at, id limit 1;
$$;

revoke execute on function
  public.sys_recovery_emails(uuid), public.sys_recovery_email_add(uuid, text, boolean),
  public.sys_recovery_email_drop(uuid, text), public.sys_recovery_email_set(uuid, text), public.sys_recovery_email_get(uuid)
  from public, anon, authenticated;
grant execute on function
  public.sys_recovery_emails(uuid), public.sys_recovery_email_add(uuid, text, boolean),
  public.sys_recovery_email_drop(uuid, text), public.sys_recovery_email_set(uuid, text), public.sys_recovery_email_get(uuid)
  to service_role;


-- =====================================================================
--  17. Family size (how many people live in the family) — same as migrations/015_family_size.sql
-- =====================================================================
alter table public.households add column if not exists family_size smallint;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'households_family_size_check') then
    alter table public.households
      add constraint households_family_size_check check (family_size is null or family_size between 1 and 20);
  end if;
end $$;


-- =====================================================================
--  18. Unique names + approval gate — same as migrations/016_unique_names_approval_gate.sql
-- =====================================================================
-- 1) One person = one name
create unique index if not exists members_full_name_unique
  on public.members ((lower(regexp_replace(btrim(full_name), '\s+', ' ', 'g'))));

-- Used by the website BEFORE creating an account (so nobody is left half-registered)
create or replace function public.sys_name_taken(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m
     where lower(regexp_replace(btrim(m.full_name), '\s+', ' ', 'g')) = lower(regexp_replace(btrim(p_name), '\s+', ' ', 'g'))
  );
$$;
revoke execute on function public.sys_name_taken(text) from public, anon, authenticated;
grant execute on function public.sys_name_taken(text) to service_role;

-- 2) Approval gate
create or replace function public.approve_user(target uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_house uuid;
  v_size  smallint;
  v_count int;
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  if private.is_owner_id(target) then raise exception 'PROTECTED_ACCOUNT'; end if;

  -- The family must be complete first. Only the owner (technical admin) may skip this.
  if not private.is_owner_id(auth.uid()) then
    select h.id, h.family_size into v_house, v_size from public.households h where h.owner_id = target;
    if v_house is null or v_size is null then raise exception 'FAMILY_SIZE_MISSING'; end if;
    select count(*) into v_count from public.members where household_id = v_house;
    if v_count < v_size then raise exception 'FAMILY_INCOMPLETE'; end if;
  end if;

  update public.profiles
     set status = 'approved', is_active = true,
         approved_by = auth.uid(), approved_at = now()
   where id = target;
  insert into public.audit_logs (actor_id, action, table_name, record_id)
  values (auth.uid(), 'approve_user', 'profiles', target);
end;
$$;

-- ===== 19) Family-size history + private face prints (migration 017) =====

-- 1) First family size
alter table public.households add column if not exists family_size_first smallint;
update public.households set family_size_first = family_size where family_size_first is null and family_size is not null;

create or replace function public.households_remember_first_size()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.family_size_first is null and new.family_size is not null then
    new.family_size_first := new.family_size;
  end if;
  return new;
end;
$$;
drop trigger if exists households_remember_first_size on public.households;
create trigger households_remember_first_size before insert or update on public.households
  for each row execute function public.households_remember_first_size();

-- 2) Face prints (private)
create table if not exists public.member_face_prints (
  member_id  uuid primary key references public.members(id) on delete cascade,
  vec        real[] not null check (array_length(vec, 1) = 128),
  created_at timestamptz not null default now()
);
alter table public.member_face_prints enable row level security;
revoke all on public.member_face_prints from public, anon, authenticated;

create or replace function public.sys_set_face_print(p_member uuid, p_vec real[])
returns void language sql security definer set search_path = '' as $$
  insert into public.member_face_prints (member_id, vec) values (p_member, p_vec)
  on conflict (member_id) do update set vec = excluded.vec, created_at = now();
$$;
revoke execute on function public.sys_set_face_print(uuid, real[]) from public, anon, authenticated;
grant execute on function public.sys_set_face_print(uuid, real[]) to service_role;

-- Pairs that look alike: one member of this house vs any other member (distance below 0.5 = very similar)
create or replace function public.sys_face_twins(p_household uuid)
returns table (member_id uuid, other_id uuid, dist double precision)
language sql stable security definer set search_path = '' as $$
  select a.member_id, b.member_id,
         sqrt((select sum((x - y) * (x - y)) from unnest(a.vec, b.vec) as t(x, y)))::double precision
    from public.member_face_prints a
    join public.members ma on ma.id = a.member_id and ma.household_id = p_household
    join public.member_face_prints b on b.member_id <> a.member_id
   where sqrt((select sum((x - y) * (x - y)) from unnest(a.vec, b.vec) as t(x, y))) < 0.5
   order by 3
   limit 20;
$$;
revoke execute on function public.sys_face_twins(uuid) from public, anon, authenticated;
grant execute on function public.sys_face_twins(uuid) to service_role;

-- ===== 20) Allow saving the family size (migration 018) =====
grant insert (family_size) on public.households to authenticated;
grant update (family_size) on public.households to authenticated;

-- ===== 21) Plain (no password) Excel download mode (migration 019) =====
alter table private.settings add column if not exists export_plain boolean not null default false;

create or replace function public.sys_export_is_plain()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select export_plain from private.settings where id = 1), false);
$$;

create or replace function public.sys_set_export_plain(p_owner uuid, p_on boolean)
returns text language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_owner_id(p_owner) then return 'not_owner'; end if;
  update private.settings set export_plain = coalesce(p_on, false), updated_at = now() where id = 1;
  insert into private.owner_log (owner_id, action)
  values (p_owner, case when coalesce(p_on, false) then 'export_plain_on' else 'export_plain_off' end);
  return 'ok';
end;
$$;

-- Setting a password, or turning downloads off, always ends "plain" mode
create or replace function public.sys_set_export_password(p_owner uuid, p_password text)
returns text language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_owner_id(p_owner) then return 'not_owner'; end if;
  if p_password is null then
    update private.settings set export_password_hash = null, export_plain = false, updated_at = now() where id = 1;
    insert into private.owner_log (owner_id, action) values (p_owner, 'export_turned_off');
    return 'ok';
  end if;
  if char_length(p_password) < 8 then return 'too_short'; end if;
  update private.settings set export_password_hash = extensions.crypt(p_password, extensions.gen_salt('bf', 10)), export_plain = false, updated_at = now() where id = 1;
  insert into private.owner_log (owner_id, action) values (p_owner, 'export_password_set');
  return 'ok';
end;
$$;

create or replace function public.sys_owner_state(p_owner uuid)
returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'is_owner', exists (select 1 from private.owners where user_id = p_owner),
    'has_passcode', exists (select 1 from private.owners where user_id = p_owner and passcode_hash is not null),
    'locked', private.recent_failures(p_owner, 'owner', 15) >= 5,
    'export_password_set', (select export_password_hash is not null from private.settings where id = 1),
    'export_plain', (select export_plain from private.settings where id = 1),
    'maintenance', coalesce((select maintenance from public.app_settings where id = 1), false)
  );
$$;

revoke execute on function public.sys_export_is_plain(), public.sys_set_export_plain(uuid, boolean) from public, anon, authenticated;
grant execute on function public.sys_export_is_plain(), public.sys_set_export_plain(uuid, boolean) to service_role;

-- 22. Excel password lockout in steps (5 min, 10 min, then owner only)
-- 'ok' | 'wrong' | 'locked' | 'locked_owner' | 'not_set'
create or replace function public.sys_check_export_password(p_user uuid, p_password text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_hash text; v_since timestamptz; v_n int; v_last timestamptz; v_mins int;
begin
  select export_password_hash into v_hash from private.settings where id = 1;
  if v_hash is null then return 'not_set'; end if;

  select coalesce(max(created_at), '-infinity') into v_since
    from private.attempts where user_id = p_user and kind = 'export' and ok;

  select count(*)::int, max(created_at) into v_n, v_last
    from private.attempts where user_id = p_user and kind = 'export' and not ok and created_at > v_since;

  if v_n >= 15 then return 'locked_owner'; end if;
  if v_n > 0 and v_n % 5 = 0 then
    v_mins := case when v_n = 5 then 5 else 10 end;
    if now() < v_last + make_interval(mins => v_mins) then return 'locked'; end if;
  end if;

  if p_password is not null and extensions.crypt(p_password, v_hash) = v_hash then
    insert into private.attempts (user_id, kind, ok) values (p_user, 'export', true);
    return 'ok';
  end if;

  insert into private.attempts (user_id, kind, ok) values (p_user, 'export', false);
  v_n := v_n + 1;
  if v_n >= 15 then return 'locked_owner'; end if;
  if v_n % 5 = 0 then return 'locked'; end if;
  return 'wrong';
end;
$$;

-- Owner unlocks Excel downloads for every admin (starts everyone's count again)
create or replace function public.sys_unlock_export(p_owner uuid)
returns int language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not private.is_owner_id(p_owner) then return -1; end if;
  insert into private.attempts (user_id, kind, ok)
    select distinct user_id, 'export', true from private.attempts where kind = 'export';
  get diagnostics n = row_count;
  insert into private.owner_log (owner_id, action) values (p_owner, 'export_unlocked');
  return n;
end;
$$;

revoke execute on function public.sys_check_export_password(uuid, text), public.sys_unlock_export(uuid) from public, anon, authenticated;
grant execute on function public.sys_check_export_password(uuid, text), public.sys_unlock_export(uuid) to service_role;

-- 23. Marital status and health status (optional)
alter table public.members add column if not exists marital_status text;
alter table public.members add column if not exists health_status text;

alter table public.members drop constraint if exists members_marital_status_check;
alter table public.members add constraint members_marital_status_check
  check (marital_status is null or marital_status in ('unmarried','married','widowed','divorced','separated'));

alter table public.members drop constraint if exists members_health_status_check;
alter table public.members add constraint members_health_status_check
  check (health_status is null or health_status in ('healthy','diabetes','blood_pressure','heart','asthma','kidney','cancer','thyroid','joint','vision_hearing','disability','mental','bedridden','other'));

grant insert (marital_status, health_status) on public.members to authenticated;
grant update (marital_status, health_status) on public.members to authenticated;

-- 24. Sahai chat helper: hourly limit per person

create table if not exists private.sahai_usage (
  id bigint generated always as identity primary key,
  usage_key text not null,
  at timestamptz not null default now()
);
create index if not exists sahai_usage_key_at on private.sahai_usage (usage_key, at desc);
alter table private.sahai_usage enable row level security;

-- Returns true and records the use if this person is under the limit, false if they must wait.
create or replace function public.sys_sahai_allow(p_key text, p_max int, p_mins int)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  n int;
begin
  if p_key is null or length(p_key) < 3 or p_max < 1 or p_mins < 1 then
    return false;
  end if;
  -- tidy old rows now and then
  if random() < 0.02 then
    delete from private.sahai_usage where at < now() - interval '2 days';
  end if;
  select count(*) into n from private.sahai_usage
   where usage_key = p_key and at > now() - make_interval(mins => p_mins);
  if n >= p_max then
    return false;
  end if;
  insert into private.sahai_usage (usage_key) values (p_key);
  return true;
end;
$$;

revoke all on function public.sys_sahai_allow(text, int, int) from public, anon, authenticated;
grant execute on function public.sys_sahai_allow(text, int, int) to service_role;


-- ===== 25) Faster database checks (migration 023) =====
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
