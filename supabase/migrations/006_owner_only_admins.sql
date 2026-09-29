-- =====================================================================
--  006: Only the owner (technical administrator) can make or remove admins.
--  Admins can no longer change roles, and can't turn off or reject
--  another admin's account. Run ONCE in Supabase > SQL Editor.
-- =====================================================================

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
