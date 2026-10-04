-- =====================================================================
--  012: First + last name (as on passport / ID), and the face check result
--   - first_name / last_name for every person (full_name = both together)
--   - face_check: did the selfie match the face on the ID photo?
--       'match'    = same person (checked on the phone)
--       'mismatch' = didn't match after several tries: the admin must check
--     Set by the server only. face_score = how different (0 = same face).
--  Run ONCE in Supabase > SQL Editor.
-- =====================================================================

alter table public.members add column if not exists first_name text;
alter table public.members add column if not exists last_name  text;
alter table public.members add column if not exists face_check text;
alter table public.members add column if not exists face_score real;

alter table public.members drop constraint if exists members_names_check;
alter table public.members add constraint members_names_check check (
  (first_name is null or char_length(first_name) between 1 and 60)
  and (last_name is null or char_length(last_name) between 1 and 60)
);
alter table public.members drop constraint if exists members_face_check_check;
alter table public.members add constraint members_face_check_check check (
  face_check is null or face_check in ('match', 'mismatch')
);

-- Families can fill in their names; the face check is set by the server only
grant insert (first_name, last_name) on public.members to authenticated;
grant update (first_name, last_name) on public.members to authenticated;
