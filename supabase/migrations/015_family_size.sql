-- =====================================================================
--  015: "How many people live in your family?"
--   Each house now says how many people are in the family (1 to 20).
--   The app compares it with the members added and reminds the family
--   until everyone is added. Old houses stay empty until they fill it in.
--  Safe to run more than once. Run in Supabase > SQL Editor.
-- =====================================================================

alter table public.households add column if not exists family_size smallint;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'households_family_size_check') then
    alter table public.households
      add constraint households_family_size_check check (family_size is null or family_size between 1 and 20);
  end if;
end $$;
