-- =====================================================================
--  005: Stronger security
--   A. Personal one-time invite codes (no more shared neighbourhood code)
--   B. Owner (technical administrator) — kept in a private area that the
--      app's normal users and admins can never read
--   C. Password for Excel downloads (stored scrambled) + wrong-try limits
--   D. Maintenance mode: the owner can close the app for everyone else
--   E. Admins can never change, turn off or delete the owner's account
--  Run ONCE in Supabase > SQL Editor.
-- =====================================================================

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
