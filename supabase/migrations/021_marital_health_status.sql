-- =====================================================================
--  021: Marital status and health status for every person (both optional)
--  Safe to run more than once. Run in Supabase > SQL Editor.
-- =====================================================================
alter table public.members add column if not exists marital_status text;
alter table public.members add column if not exists health_status text;

alter table public.members drop constraint if exists members_marital_status_check;
alter table public.members add constraint members_marital_status_check
  check (marital_status is null or marital_status in ('unmarried','married','widowed','divorced','separated'));

alter table public.members drop constraint if exists members_health_status_check;
alter table public.members add constraint members_health_status_check
  check (health_status is null or health_status in ('healthy','diabetes','blood_pressure','heart','asthma','kidney','cancer','thyroid','joint','vision_hearing','disability','mental','bedridden','other'));

grant insert (marital_status, health_status) on public.members to authenticated;
grant update (marital_status, health_status) on public.members to authenticated;
