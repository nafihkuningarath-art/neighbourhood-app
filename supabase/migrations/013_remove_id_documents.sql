-- =====================================================================
--  013: Remove ID documents completely (Aadhaar / passport / licence)
--   The committee no longer collects any ID document. This removes the
--   ID type, last 4 digits, ID photo location and the selfie-vs-ID check.
--   BEFORE running this: run scripts/remove-id-photos.mjs once, so the
--   ID photo FILES are deleted from storage too (it needs id_path).
--  Run ONCE in Supabase > SQL Editor. This cannot be undone.
-- =====================================================================

alter table public.members drop constraint if exists members_id_check;
alter table public.members drop constraint if exists members_id_path_check;
alter table public.members drop constraint if exists members_face_check_check;

alter table public.members
  drop column if exists id_type,
  drop column if exists id_last4,
  drop column if exists id_path,
  drop column if exists face_check,
  drop column if exists face_score;
