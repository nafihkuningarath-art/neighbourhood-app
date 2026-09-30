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
