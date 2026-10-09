-- =====================================================================
--  020: Excel password lockout in steps
--  5 wrong tries = locked 5 minutes. 5 more wrong = locked 10 minutes.
--  5 more wrong = locked until the owner unlocks it in the Owner console.
--  A correct password (or the owner's unlock) starts the count again.
--  Safe to run more than once. Run in Supabase > SQL Editor.
-- =====================================================================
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
