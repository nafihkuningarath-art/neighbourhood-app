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
