import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "./supabase/server";
import type { Profile } from "./types";

/** Who is logged in? (checked with the Supabase server, once per request) */
export const getMe = cache(async () => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, profile: null as Profile | null };
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle<Profile>();
  return { supabase, user, profile: profile ?? null };
});

export function isApproved(p: Profile | null): boolean {
  return !!p && p.status === "approved" && p.is_active;
}

/** Page needs an approved, active member (resident or admin) */
export async function requireMember() {
  const me = await getMe();
  if (!me.user) redirect("/login");
  if (!isApproved(me.profile)) redirect("/pending");
  return { ...me, profile: me.profile as Profile };
}

/** Page needs an approved, active admin */
export async function requireAdmin() {
  const me = await requireMember();
  if (me.profile.role !== "admin") redirect("/home");
  return me;
}

/** Where should this person land after login? */
export function homeFor(p: Profile | null) {
  if (!p || !isApproved(p)) return "/pending";
  return p.role === "admin" ? "/admin" : "/home";
}
