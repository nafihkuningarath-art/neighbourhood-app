-- 018: Let people save the family size on their house (fixes "Could not save. Please try again.")
-- Safe to run more than once. Row rules still apply: a resident can change only their own house.
grant insert (family_size) on public.households to authenticated;
grant update (family_size) on public.households to authenticated;
