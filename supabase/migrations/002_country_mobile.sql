-- =====================================================================
--  002: Phone numbers from 19 supported countries only
--  Run ONCE in Supabase > SQL Editor > New query (paste this whole file > Run).
--
--  If you see "check constraint ... is violated by some row", NOTHING was
--  changed except adding the is_valid_mobile() check. Run the query at the
--  bottom to find the numbers that don't fit, fix them, then run this again.
-- =====================================================================

-- 1. The phone number check (same list as src/lib/countries.ts; no 0 after the country code)
create or replace function public.is_valid_mobile(m text)
returns boolean language sql immutable set search_path = '' as $$
  select m ~ ('^(' ||
    '91[6-9][0-9]{9}'   || '|' ||  -- India (10 digits, starts 6-9)
    '971[1-9][0-9]{8}'  || '|' ||  -- UAE
    '966[1-9][0-9]{8}'  || '|' ||  -- Saudi Arabia
    '974[1-9][0-9]{7}'  || '|' ||  -- Qatar
    '968[1-9][0-9]{7}'  || '|' ||  -- Oman
    '965[1-9][0-9]{7}'  || '|' ||  -- Kuwait
    '973[1-9][0-9]{7}'  || '|' ||  -- Bahrain
    '44[1-9][0-9]{9}'   || '|' ||  -- United Kingdom
    '1[1-9][0-9]{9}'    || '|' ||  -- USA / Canada
    '61[1-9][0-9]{8}'   || '|' ||  -- Australia
    '64[1-9][0-9]{7,9}' || '|' ||  -- New Zealand
    '353[1-9][0-9]{8}'  || '|' ||  -- Ireland
    '49[1-9][0-9]{9,10}' || '|' ||  -- Germany
    '65[1-9][0-9]{7}'   || '|' ||  -- Singapore
    '60[1-9][0-9]{8,9}' || '|' ||  -- Malaysia
    '960[1-9][0-9]{6}'  || '|' ||  -- Maldives
    '39[1-9][0-9]{8,9}' || '|' ||  -- Italy
    '41[1-9][0-9]{8}'              -- Switzerland
  || ')$');
$$;

-- 2. Use it everywhere (all-or-nothing)
begin;

alter table public.profiles drop constraint if exists profiles_mobile_check;
alter table public.profiles add constraint profiles_mobile_check
  check (public.is_valid_mobile(mobile));

alter table public.members drop constraint if exists members_mobile_check;
alter table public.members add constraint members_mobile_check
  check (mobile is null or public.is_valid_mobile(mobile));

alter table public.households drop constraint if exists households_extra_contact_check;
alter table public.households add constraint households_extra_contact_check
  check (extra_contact is null or public.is_valid_mobile(extra_contact));

create or replace function public.check_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_code   text;
  v_mobile text;
begin
  select invite_code into v_code from public.app_settings where id = 1;

  if coalesce(new.raw_user_meta_data ->> 'invite_code', '') <> v_code then
    raise exception 'INVALID_INVITE_CODE';
  end if;

  -- The mobile must be a valid number for one of our countries, and the login email must be <that mobile>@...
  v_mobile := coalesce(new.raw_user_meta_data ->> 'mobile', '');
  if not public.is_valid_mobile(v_mobile) or split_part(coalesce(new.email, ''), '@', 1) <> v_mobile then
    raise exception 'INVALID_SIGNUP';
  end if;

  if coalesce((new.raw_user_meta_data ->> 'consent')::boolean, false) is not true then
    raise exception 'CONSENT_REQUIRED';
  end if;

  new.raw_user_meta_data := new.raw_user_meta_data - 'invite_code';
  return new;
end;
$$;

commit;

-- ---------------------------------------------------------------------
-- ONLY IF step 2 failed: find the saved numbers that don't fit
-- (select these lines and click Run):
--
-- select 'profile' as what, id, full_name as name, mobile as number from public.profiles where not public.is_valid_mobile(mobile)
-- union all
-- select 'member', id, full_name, mobile from public.members where mobile is not null and not public.is_valid_mobile(mobile)
-- union all
-- select 'house extra contact', id, house_name, extra_contact from public.households where extra_contact is not null and not public.is_valid_mobile(extra_contact);
-- ---------------------------------------------------------------------
