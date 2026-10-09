-- =====================================================================
--  019: Excel download without a password ("plain file", opens in Google Sheets)
--  Google Sheets / Drive cannot open a password-locked Excel file. The owner can now choose:
--    locked  = password needed, file opens only in Microsoft Excel (default)
--    plain   = no password, opens in Google Sheets and Excel (admins only, every download logged + alerted)
--    off     = no downloads
--  Safe to run more than once. Run in Supabase > SQL Editor.
-- =====================================================================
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
