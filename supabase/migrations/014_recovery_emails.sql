-- =====================================================================
--  014: Recovery email asked at registration + "add another recovery email"
--   - Each person can keep up to 2 recovery emails.
--   - An email typed at registration is saved straight away. It is marked
--     "confirmed" once the person types the 6-digit code sent to it
--     (codes reach everyone only after our own email domain is set up).
--   - Password-reset codes go only to CONFIRMED emails.
--  Safe to run more than once. Run in Supabase > SQL Editor.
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
