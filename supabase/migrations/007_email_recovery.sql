-- =====================================================================
--  007: Forgot password by email code
--   - Each person can add a recovery email (confirmed with a 6-digit code)
--   - "Forgot password?" sends a 6-digit code to that email
--   - Codes: scrambled, 10 minutes, one use, 5 wrong tries, 3 per hour
--   - Everything is in the private area: admins can't see anyone's email
--  Run ONCE in Supabase > SQL Editor.
-- =====================================================================

create table if not exists private.recovery_emails (
  user_id     uuid primary key references public.profiles(id) on delete cascade,
  email       text not null check (char_length(email) between 5 and 120),
  verified_at timestamptz not null default now()
);

create table if not exists private.email_codes (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  purpose    text not null check (purpose in ('verify', 'reset')),
  email      text not null,
  code_hash  text not null,
  attempts   int not null default 0,
  expires_at timestamptz not null,
  used_at    timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists email_codes_lookup on private.email_codes (user_id, purpose, created_at desc);

alter table private.recovery_emails enable row level security;
alter table private.email_codes enable row level security;
revoke all on private.recovery_emails, private.email_codes from public, anon, authenticated;

create or replace function private.code_hash(p_user uuid, p_code text)
returns text language sql immutable set search_path = '' as $$
  select encode(extensions.digest(p_user::text || ':' || coalesce(p_code, ''), 'sha256'), 'hex');
$$;

-- Makes a new 6-digit code. Returns the code, or 'rate_limited' (max 3 per hour).
create or replace function public.sys_email_code_create(p_user uuid, p_purpose text, p_email text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_code text;
  v_num  bigint;
begin
  if (select count(*) from private.email_codes
       where user_id = p_user and purpose = p_purpose and created_at > now() - interval '1 hour') >= 3 then
    return 'rate_limited';
  end if;
  -- older unused codes stop working
  update private.email_codes set used_at = now()
   where user_id = p_user and purpose = p_purpose and used_at is null;
  v_num := ('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint;
  v_code := lpad((v_num % 1000000)::text, 6, '0');
  insert into private.email_codes (user_id, purpose, email, code_hash, expires_at)
  values (p_user, p_purpose, lower(trim(p_email)), private.code_hash(p_user, v_code), now() + interval '10 minutes');
  return v_code;
end;
$$;

-- Checks a code. Returns json {status: ok|wrong|expired|locked|none, email}
create or replace function public.sys_email_code_check(p_user uuid, p_purpose text, p_code text)
returns json language plpgsql security definer set search_path = '' as $$
declare
  r private.email_codes;
begin
  select * into r from private.email_codes
   where user_id = p_user and purpose = p_purpose and used_at is null
   order by created_at desc limit 1
   for update;
  if not found then return json_build_object('status', 'none'); end if;
  if r.expires_at < now() then
    update private.email_codes set used_at = now() where id = r.id;
    return json_build_object('status', 'expired');
  end if;
  if r.code_hash = private.code_hash(p_user, trim(coalesce(p_code, ''))) then
    update private.email_codes set used_at = now() where id = r.id;
    return json_build_object('status', 'ok', 'email', r.email);
  end if;
  update private.email_codes set attempts = attempts + 1,
         used_at = case when attempts + 1 >= 5 then now() else null end
   where id = r.id;
  return json_build_object('status', case when r.attempts + 1 >= 5 then 'locked' else 'wrong' end);
end;
$$;

create or replace function public.sys_recovery_email_set(p_user uuid, p_email text)
returns void language sql security definer set search_path = '' as $$
  insert into private.recovery_emails (user_id, email, verified_at) values (p_user, lower(trim(p_email)), now())
  on conflict (user_id) do update set email = excluded.email, verified_at = now();
$$;

create or replace function public.sys_recovery_email_get(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select email from private.recovery_emails where user_id = p_user;
$$;

create or replace function public.sys_recovery_email_remove(p_user uuid)
returns void language sql security definer set search_path = '' as $$
  delete from private.recovery_emails where user_id = p_user;
$$;

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function
  public.sys_email_code_create(uuid, text, text), public.sys_email_code_check(uuid, text, text),
  public.sys_recovery_email_set(uuid, text), public.sys_recovery_email_get(uuid), public.sys_recovery_email_remove(uuid)
  from public, anon, authenticated;
grant execute on function
  public.sys_email_code_create(uuid, text, text), public.sys_email_code_check(uuid, text, text),
  public.sys_recovery_email_set(uuid, text), public.sys_recovery_email_get(uuid), public.sys_recovery_email_remove(uuid)
  to service_role;
