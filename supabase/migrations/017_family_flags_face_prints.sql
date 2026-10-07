-- =====================================================================
--  017: Two helpers for the committee (flags only, nothing is blocked)
--   1) Remember the FIRST family size a person gave, so admins can see
--      "number changed from 5 to 3".
--   2) Keep a private "face print" (128 numbers, NOT a photo) of each member,
--      so admins are warned when two members may be the same person.
--      Nobody except the server can read these. They are deleted with the member.
--  Safe to run more than once. Run in Supabase > SQL Editor.
-- =====================================================================

-- 1) First family size
alter table public.households add column if not exists family_size_first smallint;
update public.households set family_size_first = family_size where family_size_first is null and family_size is not null;

create or replace function public.households_remember_first_size()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.family_size_first is null and new.family_size is not null then
    new.family_size_first := new.family_size;
  end if;
  return new;
end;
$$;
drop trigger if exists households_remember_first_size on public.households;
create trigger households_remember_first_size before insert or update on public.households
  for each row execute function public.households_remember_first_size();

-- 2) Face prints (private)
create table if not exists public.member_face_prints (
  member_id  uuid primary key references public.members(id) on delete cascade,
  vec        real[] not null check (array_length(vec, 1) = 128),
  created_at timestamptz not null default now()
);
alter table public.member_face_prints enable row level security;
revoke all on public.member_face_prints from public, anon, authenticated;

create or replace function public.sys_set_face_print(p_member uuid, p_vec real[])
returns void language sql security definer set search_path = '' as $$
  insert into public.member_face_prints (member_id, vec) values (p_member, p_vec)
  on conflict (member_id) do update set vec = excluded.vec, created_at = now();
$$;
revoke execute on function public.sys_set_face_print(uuid, real[]) from public, anon, authenticated;
grant execute on function public.sys_set_face_print(uuid, real[]) to service_role;

-- Pairs that look alike: one member of this house vs any other member (distance below 0.5 = very similar)
create or replace function public.sys_face_twins(p_household uuid)
returns table (member_id uuid, other_id uuid, dist double precision)
language sql stable security definer set search_path = '' as $$
  select a.member_id, b.member_id,
         sqrt((select sum((x - y) * (x - y)) from unnest(a.vec, b.vec) as t(x, y)))::double precision
    from public.member_face_prints a
    join public.members ma on ma.id = a.member_id and ma.household_id = p_household
    join public.member_face_prints b on b.member_id <> a.member_id
   where sqrt((select sum((x - y) * (x - y)) from unnest(a.vec, b.vec) as t(x, y))) < 0.5
   order by 3
   limit 20;
$$;
revoke execute on function public.sys_face_twins(uuid) from public, anon, authenticated;
grant execute on function public.sys_face_twins(uuid) to service_role;
