-- =====================================================================
--  008: Dashboard news bar, photos/PDFs on posts, blood requests
--   - Posts get a type: News / Announcement / Urgent / Blood needed
--   - Admins can add up to 4 photos or PDFs to a post (private storage,
--     only approved members can open them, through short-lived links)
--   - Residents can ask for blood. Only admins see the request. After an
--     admin calls and checks, it is shared with everyone as "Blood needed".
--  Run ONCE in Supabase > SQL Editor.
-- =====================================================================

-- A. Post type, files, and how long it stays on the moving bar -----------
-- (public so the check can run for the admin who posts; it only looks at the list it is given)
create or replace function public.valid_post_files(f jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(f) = 'array'
     and jsonb_array_length(f) <= 4
     and not exists (
       select 1 from jsonb_array_elements(f) e
        where jsonb_typeof(e) <> 'object'
           or coalesce(e ->> 'path', '') !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$'
           or coalesce(e ->> 'type', '') not in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')
           or char_length(coalesce(e ->> 'name', '')) not between 1 and 120
     );
$$;

alter table public.announcements add column if not exists kind text not null default 'news';
alter table public.announcements add column if not exists files jsonb not null default '[]'::jsonb;
alter table public.announcements add column if not exists show_until date;
alter table public.announcements drop constraint if exists announcements_kind_check;
alter table public.announcements add constraint announcements_kind_check
  check (kind in ('news', 'announcement', 'urgent', 'blood'));
alter table public.announcements drop constraint if exists announcements_files_check;
alter table public.announcements add constraint announcements_files_check check (public.valid_post_files(files));

-- B. Blood requests (a family asks, admins check and share) --------------
create table if not exists public.blood_requests (
  id              uuid primary key default gen_random_uuid(),
  household_id    uuid not null references public.households(id) on delete cascade,
  created_by      uuid default auth.uid() references public.profiles(id) on delete set null,
  patient_name    text not null check (char_length(patient_name) between 2 and 80),
  blood_group     text not null check (blood_group in ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
  units           int  not null default 1 check (units between 1 and 20),
  hospital        text not null check (char_length(hospital) between 2 and 150),
  needed_on       date not null,
  contact_phone   text not null check (public.is_valid_mobile(contact_phone)),
  note            text check (char_length(note) <= 500),
  status          text not null default 'pending' check (status in ('pending', 'shared', 'declined', 'closed')),
  admin_note      text check (char_length(admin_note) <= 500),
  announcement_id uuid references public.announcements(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists blood_requests_status_idx on public.blood_requests (status, created_at desc);

alter table public.blood_requests enable row level security;
revoke all on public.blood_requests from anon;

drop policy if exists "blood_read" on public.blood_requests;
drop policy if exists "blood_create" on public.blood_requests;
drop policy if exists "blood_admin_update" on public.blood_requests;
drop policy if exists "blood_admin_delete" on public.blood_requests;
create policy "blood_read" on public.blood_requests for select to authenticated
  using (public.owns_household(household_id) or public.is_admin());
create policy "blood_create" on public.blood_requests for insert to authenticated
  with check (public.owns_household(household_id) and created_by = auth.uid() and status = 'pending');
create policy "blood_admin_update" on public.blood_requests for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "blood_admin_delete" on public.blood_requests for delete to authenticated using (public.is_admin());
revoke insert, update on public.blood_requests from authenticated;
grant select, delete on public.blood_requests to authenticated;
grant insert (household_id, patient_name, blood_group, units, hospital, needed_on, contact_phone, note)
  on public.blood_requests to authenticated;
grant update (status, admin_note, announcement_id) on public.blood_requests to authenticated;

drop trigger if exists blood_requests_updated_at on public.blood_requests;
create trigger blood_requests_updated_at before update on public.blood_requests
  for each row execute function public.set_updated_at();
drop trigger if exists audit_blood_requests on public.blood_requests;
create trigger audit_blood_requests after insert or update or delete on public.blood_requests
  for each row execute function public.log_change();

-- C. Private file storage for post photos / PDFs -------------------------
--  No access rules are added on purpose: only the server (secret key) can
--  read or write. The app checks the person is an approved member first.
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('news-files', 'news-files', false, 5242880,
            array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
    on conflict (id) do update
      set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
  end if;
end;
$$;

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.valid_post_files(jsonb) from public, anon;
grant execute on function public.valid_post_files(jsonb) to authenticated;
