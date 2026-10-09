"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { alertOwner, endOwnerSession, ownerGate, ownerLog, requireOwner, startOwnerSession } from "@/lib/owner";
import { fail, UUID_RE } from "@/lib/validate";
import type { FormState } from "@/lib/types";

function refresh() {
  revalidatePath("/owner");
}

function targetId(fd: FormData) {
  const id = String(fd.get("user_id") ?? "");
  return UUID_RE.test(id) ? id : null;
}

async function nameOf(id: string) {
  const { data } = await createAdminClient().from("profiles").select("full_name, mobile").eq("id", id).maybeSingle();
  return data ? `${data.full_name} (+${data.mobile})` : "unknown";
}

/* ------------------------------ Getting in ------------------------------ */

export async function unlockOwner(_: FormState, fd: FormData): Promise<FormState> {
  const { user } = await ownerGate();
  const { data } = await createAdminClient().rpc("sys_owner_check", { p_owner: user.id, p_code: String(fd.get("passcode") ?? "") });
  if (data === "locked") {
    after(() => alertOwner("⚠️ Owner console locked", "5 wrong passcode tries. Locked for 15 minutes."));
    return { error: "Too many wrong tries. Locked for 15 minutes." };
  }
  if (data !== "ok") return { error: "Wrong passcode." };
  await startOwnerSession(user.id);
  await ownerLog(user.id, "console_opened");
  redirect("/owner");
}

export async function setupPasscode(_: FormState, fd: FormData): Promise<FormState> {
  const { user, state } = await ownerGate();
  if (state.has_passcode) return { error: "A passcode is already set." };
  const next = String(fd.get("passcode") ?? "");
  if (next.length < 10) return { error: "Use at least 10 characters." };
  if (next !== String(fd.get("confirm") ?? "")) return { error: "The two passcodes don't match." };
  const { data } = await createAdminClient().rpc("sys_owner_set_passcode", { p_owner: user.id, p_new: next, p_current: null });
  if (data !== "ok") return { error: "Could not save the passcode." };
  await startOwnerSession(user.id);
  redirect("/owner");
}

export async function changePasscode(_: FormState, fd: FormData): Promise<FormState> {
  const { user } = await requireOwner();
  const next = String(fd.get("passcode") ?? "");
  if (next.length < 10) return { error: "Use at least 10 characters." };
  if (next !== String(fd.get("confirm") ?? "")) return { error: "The two new passcodes don't match." };
  const { data } = await createAdminClient().rpc("sys_owner_set_passcode", {
    p_owner: user.id, p_new: next, p_current: String(fd.get("current") ?? ""),
  });
  if (data === "wrong") return { error: "Your current passcode is wrong." };
  if (data !== "ok") return { error: "Could not change the passcode." };
  return { ok: "Passcode changed." };
}

export async function lockConsole() {
  await endOwnerSession();
  redirect("/home");
}

/* ---------------------------- Whole-app controls ---------------------------- */

export async function setMaintenance(_: FormState, fd: FormData): Promise<FormState> {
  const { user } = await requireOwner();
  const on = fd.get("on") === "true";
  const { error } = await createAdminClient().rpc("sys_set_maintenance", { p_owner: user.id, p_on: on });
  if (error) return { error: "Could not change it." };
  refresh();
  return { ok: on ? "App closed for everyone except you." : "App open again." };
}

export async function setExportPassword(_: FormState, fd: FormData): Promise<FormState> {
  const { user } = await requireOwner();
  const off = fd.get("off") === "true";
  const pw = String(fd.get("password") ?? "");
  if (!off) {
    if (pw.length < 8) return fail(fd, "Use at least 8 characters.");
    if (pw !== String(fd.get("confirm") ?? "")) return fail(fd, "The two passwords don't match.");
  }
  const { data } = await createAdminClient().rpc("sys_set_export_password", { p_owner: user.id, p_password: off ? null : pw });
  if (data !== "ok") return { error: "Could not save." };
  refresh();
  return { ok: off ? "Excel downloads turned off for admins." : "Export password saved. Give it only to the admins who need it." };
}

/** Owner: download Excel without a password (opens in Google Sheets) or go back to the locked file */
export async function setExportPlain(_: FormState, fd: FormData): Promise<FormState> {
  const { user } = await requireOwner();
  const on = fd.get("on") === "true";
  const { data } = await createAdminClient().rpc("sys_set_export_plain", { p_owner: user.id, p_on: on });
  if (data !== "ok") return { error: "Could not save." };
  refresh();
  return { ok: on
    ? "Password is off. Admins can now download a plain Excel file that opens in Google Sheets."
    : "Password is back on. Downloads need the export password again (if none is set, downloads are off)." };
}

export async function revokeAllInvites(): Promise<FormState> {
  const { user } = await requireOwner();
  const { data, error } = await createAdminClient().rpc("sys_revoke_all_invites", { p_owner: user.id });
  if (error) return { error: "Could not cancel." };
  refresh();
  return { ok: `${data ?? 0} unused codes cancelled.` };
}

export async function unlockExport(): Promise<FormState> {
  const { user } = await requireOwner();
  const { data, error } = await createAdminClient().rpc("sys_unlock_export", { p_owner: user.id });
  if (error || data === -1) return { error: "Could not unlock." };
  refresh();
  return { ok: "Excel downloads unlocked for everyone." };
}

/** Shared registration code for the first big sign-up. A NEW random code each time it's turned on. */
export async function sharedCodeOn(_: FormState, fd: FormData): Promise<FormState> {
  const { user } = await requireOwner();
  const days = Number(fd.get("days"));
  if (![0, 7, 14, 30, 60].includes(days)) return { error: "Please choose how long it works." };
  const { data } = await createAdminClient().rpc("sys_shared_code_on", { p_owner: user.id, p_days: days });
  if (typeof data !== "string" || !data.startsWith("PZ-")) return { error: "Could not turn it on." };
  refresh();
  revalidatePath("/admin/invites");
  return { ok: `Shared code ${data} is on ${days ? `for ${days} days` : "until you turn it off"}. Admins can see it on their Invite page.` };
}

export async function sharedCodeOff(): Promise<FormState> {
  const { user } = await requireOwner();
  const { data } = await createAdminClient().rpc("sys_shared_code_off", { p_owner: user.id });
  if (data !== "ok") return { error: "Could not turn it off." };
  refresh();
  revalidatePath("/admin/invites");
  return { ok: "Shared code turned off. It stops working now. Personal codes still work." };
}

/* ------------------------------- Accounts ------------------------------- */

export async function lockAccount(_: FormState, fd: FormData): Promise<FormState> {
  const { user } = await requireOwner();
  const id = targetId(fd);
  if (!id || id === user.id) return { error: "Not allowed." };
  const admin = createAdminClient();
  const { error } = await admin.auth.admin.updateUserById(id, { ban_duration: "876000h" });
  if (error) return { error: "Could not lock this account." };
  await admin.from("profiles").update({ is_active: false }).eq("id", id);
  await ownerLog(user.id, "account_locked", await nameOf(id));
  refresh();
  return { ok: "Locked. They are logged out and can't log in." };
}

export async function unlockAccount(_: FormState, fd: FormData): Promise<FormState> {
  const { user } = await requireOwner();
  const id = targetId(fd);
  if (!id || id === user.id) return { error: "Not allowed." };
  const admin = createAdminClient();
  const { error } = await admin.auth.admin.updateUserById(id, { ban_duration: "none" });
  if (error) return { error: "Could not unlock this account." };
  await admin.from("profiles").update({ is_active: true }).eq("id", id);
  await ownerLog(user.id, "account_unlocked", await nameOf(id));
  refresh();
  return { ok: "Unlocked." };
}

/** Only the owner can make admins. At most 2 admins besides the owner. */
const MAX_ADMINS = 2;

export async function makeAdmin(_: FormState, fd: FormData): Promise<FormState> {
  const { user } = await requireOwner();
  const id = targetId(fd);
  if (!id || id === user.id) return { error: "Not allowed." };
  const admin = createAdminClient();
  const { data: target } = await admin.from("profiles").select("role, status, is_active").eq("id", id).maybeSingle();
  if (!target || target.status !== "approved" || !target.is_active) return { error: "Only approved, active accounts can be made admin." };
  if (target.role === "admin") return { ok: "Already an admin." };
  const { count } = await admin.from("profiles").select("id", { count: "exact", head: true })
    .eq("role", "admin").neq("id", user.id);
  if ((count ?? 0) >= MAX_ADMINS) return { error: `There are already ${MAX_ADMINS} admins. Remove one first.` };
  const { error } = await admin.from("profiles").update({ role: "admin" }).eq("id", id);
  if (error) return { error: "Could not change." };
  await ownerLog(user.id, "admin_added", await nameOf(id));
  refresh();
  return { ok: "Now an admin." };
}

export async function removeAdmin(_: FormState, fd: FormData): Promise<FormState> {
  const { user } = await requireOwner();
  const id = targetId(fd);
  if (!id || id === user.id) return { error: "Not allowed." };
  const { error } = await createAdminClient().from("profiles").update({ role: "resident" }).eq("id", id);
  if (error) return { error: "Could not change." };
  await ownerLog(user.id, "admin_removed", await nameOf(id));
  refresh();
  return { ok: "Now a normal resident." };
}
