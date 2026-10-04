-- =====================================================================
--  011: PJ Care — people details
--   A. PJ codes: every person gets PJ-1001, PJ-1002 ... ; houses PJ-H-1001
--   B. Photo (everyone), ID proof (18+): type + last 4 digits + photo
--   C. Work: not working / in Kerala-India (local) / abroad (country + city)
--   D. A phone number can be used only ONCE (one account or one family member)
--   E. House number optional; ward from a fixed list
--   F. Photos / videos / files on "Report a problem"
--   G. Private storage for people photos and problem files
--  Run ONCE in Supabase > SQL Editor.
-- =====================================================================

-- A. PJ codes ------------------------------------------------------------
create sequence if not exists public.person_code_seq start 1001;

create or replace function public.next_person_code()
returns text language sql volatile security definer set search_path = '' as $$
  select 'PJ-' || nextval('public.person_code_seq')::text;
$$;

alter table public.members add column if not exists person_code text;
do $$
declare r record;
begin
  for r in select id from public.members where person_code is null order by created_at loop
    update public.members set person_code = public.next_person_code() where id = r.id;
  end loop;
end;
$$;
alter table public.members alter column person_code set default public.next_person_code();
alter table public.members alter column person_code set not null;
create unique index if not exists members_person_code_key on public.members (person_code);

-- Houses: PC-1001 -> PJ-H-1001 (and new houses get PJ-H-...)
update public.households set family_code = 'PJ-H-' || substr(family_code, 4) where family_code like 'PC-%';
alter table public.households alter column family_code set default ('PJ-H-' || nextval('public.family_code_seq'));

-- B + C. Photo, ID proof, work ---------------------------------------------
alter table public.members add column if not exists photo_path text;
alter table public.members add column if not exists id_type    text;
alter table public.members add column if not exists id_last4   text;
alter table public.members add column if not exists id_path    text;
alter table public.members add column if not exists work_status  text;
alter table public.members add column if not exists work_country text;
alter table public.members add column if not exists work_city    text;

alter table public.members drop constraint if exists members_photo_path_check;
alter table public.members add constraint members_photo_path_check
  check (photo_path is null or photo_path ~ ('^' || household_id::text || '/[0-9a-f-]{36}\.jpg$'));
alter table public.members drop constraint if exists members_id_path_check;
alter table public.members add constraint members_id_path_check
  check (id_path is null or id_path ~ ('^' || household_id::text || '/[0-9a-f-]{36}\.jpg$'));
alter table public.members drop constraint if exists members_id_check;
alter table public.members add constraint members_id_check check (
  (id_type is null and id_last4 is null)
  or (id_type in ('passport', 'licence', 'aadhaar') and coalesce(id_last4, '') ~ '^[0-9A-Z]{4}$')
);
alter table public.members drop constraint if exists members_work_check;
alter table public.members add constraint members_work_check check (
  (work_status is null and work_country is null and work_city is null)
  or (work_status = 'not_working' and work_country is null and work_city is null)
  or (work_status = 'local' and work_country is null and char_length(coalesce(work_city, '')) <= 60)
  or (work_status = 'abroad'
      and coalesce(work_country, '') in ('AE','SA','QA','OM','KW','BH','GB','US','CA','AU','NZ','IE','DE','SG','MY','MV','IT','CH')
      and char_length(coalesce(work_city, '')) between 2 and 60)
);
create index if not exists members_work_idx on public.members (work_status, work_country, lower(work_city));

-- Families can fill in only these columns. PJ code and the photo/ID file
-- locations are set by the server only (after it checks the upload).
revoke insert, update on public.members from authenticated;
grant insert (household_id, full_name, date_of_birth, gender, relation, mobile, occupation, notes,
              blood_group, is_volunteer, volunteer_skills, id_type, id_last4, work_status, work_country, work_city)
  on public.members to authenticated;
grant update (full_name, date_of_birth, gender, relation, mobile, occupation, notes,
              blood_group, is_volunteer, volunteer_skills, id_type, id_last4, work_status, work_country, work_city)
  on public.members to authenticated;
grant execute on function public.next_person_code() to authenticated;

-- D. One phone number = one person -------------------------------------------
create unique index if not exists members_mobile_key on public.members (mobile) where mobile is not null;

create or replace function private.check_member_mobile()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.mobile is not null and exists (
    select 1 from public.profiles p
     where p.mobile = new.mobile
       and p.id <> (select h.owner_id from public.households h where h.id = new.household_id)
  ) then
    raise exception 'MOBILE_TAKEN';
  end if;
  return new;
end;
$$;
drop trigger if exists members_mobile_once on public.members;
create trigger members_mobile_once before insert or update of mobile on public.members
  for each row execute function private.check_member_mobile();

-- Registration: refuse a number that is already a family member somewhere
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

  if exists (select 1 from public.members m where m.mobile = v_mobile) then
    raise exception 'MOBILE_TAKEN';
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

-- E. House number optional, ward from the list (old houses keep their value until edited)
alter table public.households alter column house_number drop not null;
alter table public.households drop constraint if exists households_ward_check;
alter table public.households add constraint households_ward_check check (
  local_area is null or local_area in ('Pazhanchana', 'Mottammal', 'Muthra', 'Pazhayangadi', 'Changan',
                                       'Village', 'Kumicheel', 'Ellath', 'Mangode', '8/4 City')
) not valid;

-- F. Files on "Report a problem" (up to 3: photos, videos, PDF) ---------------
create or replace function public.valid_complaint_files(f jsonb, hid uuid)
returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(f) = 'array'
     and jsonb_array_length(f) <= 3
     and not exists (
       select 1 from jsonb_array_elements(f) e
        where jsonb_typeof(e) <> 'object'
           or coalesce(e ->> 'path', '') !~ ('^' || hid::text || '/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|pdf|mp4|mov|webm)$')
           or coalesce(e ->> 'type', '') not in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf',
                                                 'video/mp4', 'video/quicktime', 'video/webm')
           or char_length(coalesce(e ->> 'name', '')) not between 1 and 120
     );
$$;
revoke execute on function public.valid_complaint_files(jsonb, uuid) from public, anon;
grant execute on function public.valid_complaint_files(jsonb, uuid) to authenticated;

alter table public.complaints add column if not exists files jsonb not null default '[]'::jsonb;
alter table public.complaints drop constraint if exists complaints_files_check;
alter table public.complaints add constraint complaints_files_check check (public.valid_complaint_files(files, household_id));
grant insert (household_id, category, title, description, files) on public.complaints to authenticated;

-- G. Private storage (no access rules on purpose: only the server can read/write) ---
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('people-files', 'people-files', false, 3145728, array['image/jpeg'])
    on conflict (id) do update
      set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('complaint-files', 'complaint-files', false, 26214400,
            array['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'video/mp4', 'video/quicktime', 'video/webm'])
    on conflict (id) do update
      set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
  end if;
end;
$$;

revoke execute on all functions in schema private from public, anon, authenticated;
