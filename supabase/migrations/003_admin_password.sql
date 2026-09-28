-- =====================================================================
--  003: An extra password is needed to make someone admin or remove
--  admin rights. Only a scrambled (hashed) copy is stored.
--  Run ONCE in Supabase > SQL Editor.
--  To set or change the password afterwards, run (as the project owner):
--    update public.app_settings
--       set admin_code_hash = extensions.crypt('NEW-PASSWORD', extensions.gen_salt('bf'))
--     where id = 1;
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

alter table public.app_settings add column if not exists admin_code_hash text;

drop function if exists public.set_user_role(uuid, text);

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

revoke execute on function public.set_user_role(uuid, text, text) from public, anon;
grant execute on function public.set_user_role(uuid, text, text) to authenticated;

-- Admins may read settings, but never the password hash
revoke select on public.app_settings from authenticated;
grant select (id, invite_code, updated_at) on public.app_settings to authenticated;
