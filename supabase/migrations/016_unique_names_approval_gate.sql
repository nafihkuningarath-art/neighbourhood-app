-- =====================================================================
--  016: Every person can be registered only once + approval gate
--   1) A full name can be used by only ONE person (capitals and extra
--      spaces are ignored: "ALI  khan" = "Ali Khan").
--   2) A resident can be approved only after ALL family members are added
--      (as many as the "family size" they gave). The technical owner can skip this.
--  Safe to run more than once. Run in Supabase > SQL Editor.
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
