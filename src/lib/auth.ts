import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "./supabase/server";
import type { Profile } from "./types";

/** The person id written inside a login token (not checked here, see getMe) */
function tokenUserId(token: string): string | null {
  try {
    const { sub } = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()) as { sub?: unknown };
    return typeof sub === "string" ? sub : null;
  } catch {
    return null;
  }
}

/** Who is logged in? (checked with the Supabase server, once per request) */
export const getMe = cache(async () => {
  const supabase = await createClient();
  const nobody = { supabase, user: null, profile: null as Profile | null, open: true };
  const { data: { session } } = await supabase.auth.getSession(); // reads the cookie only
  const id = session ? tokenUserId(session.access_token) : null;
  if (!id) return nobody;
  // All three together (one wait instead of two). The cookie alone is never trusted: getUser() checks it with
  // the login server, and the database checks the same token itself before returning any row.
  const [{ data: { user } }, { data: profile }, { data: open }] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from("profiles").select("*").eq("id", id).maybeSingle<Profile>(),
    supabase.rpc("app_open"),
  ]);
  if (!user || user.id !== id) return nobody;
  // "open" is false only while the app is closed for maintenance (never for the owner)
  return { supabase, user, profile: profile ?? null, open: open !== false };
});

export function isApproved(p: Profile | null): boolean {
  return !!p && p.status === "approved" && p.is_active;
}

/** Page needs an approved, active member (resident or admin) */
export async function requireMember() {
  const me = await getMe();
  if (!me.user) redirect("/login");
  if (!me.open) redirect("/closed");
  if (!isApproved(me.profile)) redirect("/pending");
  return { ...me, profile: me.profile as Profile };
}

/** Logged in and not rejected / turned off (people still waiting for approval are allowed) */
export async function requireAccount() {
  const me = await getMe();
  if (!me.user || !me.profile) redirect("/login");
  if (!me.profile.is_active || !["pending", "approved"].includes(me.profile.status)) redirect("/pending");
  return { ...me, user: me.user, profile: me.profile };
}

/** Approved members, and people still waiting for approval (they must add their whole family first) */
export async function requireFamilyEditor() {
  const me = await requireAccount();
  if (!me.open) redirect("/closed");
  return { ...me, waiting: me.profile.status !== "approved" };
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
