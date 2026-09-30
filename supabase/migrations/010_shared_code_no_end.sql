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
