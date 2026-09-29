"use server";

import { randomInt } from "node:crypto";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendPush } from "@/lib/push";
import { alertOwner, isOwner } from "@/lib/owner";
import { text, UUID_RE, fail } from "@/lib/validate";
import type { FormState } from "@/lib/types";

function target(fd: FormData) {
  const t = String(fd.get("user_id") ?? "");
  return UUID_RE.test(t) ? t : null;
}

function friendly(message: string) {
  if (message.includes("CANNOT_CHANGE_SELF")) return "You can't do this to your own account.";
  if (message.includes("NOT_ALLOWED")) return "Only admins can do this.";
  if (message.includes("WRONG_ADMIN_CODE")) return "Wrong admin password. Nothing was changed.";
  if (message.includes("ADMIN_CODE_NOT_SET")) return "The admin password has not been set up yet.";
  if (message.includes("CODE_TOO_SHORT")) return "The code must be at least 6 characters.";
  if (message.includes("PROTECTED_ACCOUNT")) return "This account can't be changed.";
  if (message.includes("NOT_PENDING")) return "Only waiting registrations can be rejected. Use 'Turn account off' instead.";
  return "Something went wrong. Please try again.";
}

async function nameOf(id: string) {
  const { data } = await createAdminClient().from("profiles").select("full_name").eq("id", id).maybeSingle();
  return data?.full_name ?? "Someone";
}

function refresh() {
  revalidatePath("/admin", "layout");
}

export async function approveUser(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const id = target(fd);
  if (!id) return fail(fd, "User not found.");
  const { error } = await supabase.rpc("approve_user", { target: id });
  if (error) return fail(fd, friendly(error.message));
  after(() => sendPush({ userIds: [id] }, {
    title: "Welcome to Pazhanjana Care ✅",
    body: "Your account is approved. Tap to add your house and family.",
    url: "/home",
    tag: "approved",
  }));
  refresh();
  return { ok: "Approved ✓" };
}

export async function rejectUser(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const id = target(fd);
  if (!id) return fail(fd, "User not found.");
  const { error } = await supabase.rpc("reject_user", { target: id });
  if (error) return fail(fd, friendly(error.message));
  refresh();
  return { ok: "Rejected" };
}

export async function setActive(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const id = target(fd);
  if (!id) return fail(fd, "User not found.");
  const active = fd.get("active") === "true";
  const { error } = await supabase.rpc("set_user_active", { target: id, active });
  if (error) return fail(fd, friendly(error.message));
  refresh();
  return { ok: active ? "Account turned on" : "Account turned off" };
}

export async function setRole(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireAdmin();
  const { supabase } = me;
  const id = target(fd);
  const role = fd.get("role") === "admin" ? "admin" : "resident";
  const adminCode = String(fd.get("admin_code") ?? "");
  if (!id) return fail(fd, "User not found.");
  if (!adminCode) return fail(fd, "Please type the admin password.");
  const { error } = await supabase.rpc("set_user_role", { target: id, new_role: role, admin_code: adminCode });
  if (error) return fail(fd, friendly(error.message));
  const who = await nameOf(id);
  after(() => alertOwner(role === "admin" ? "🛡 New admin added" : "🛡 Admin rights removed",
    `${who} by ${me.profile.full_name}`));
  refresh();
  return { ok: role === "admin" ? "Now an admin" : "Now a resident" };
}

/** No 0, O, 1, l or I, so it's easy to read out over the phone */
const TEMP_PW_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

/** Makes a random 12-character temporary password like "Kd7m-R4xq-9TzP" */
function tempPassword() {
  const chars = Array.from({ length: 12 }, () => TEMP_PW_ALPHABET[randomInt(TEMP_PW_ALPHABET.length)]).join("");
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8)}`;
}

export async function resetPassword(_: FormState, fd: FormData): Promise<FormState> {
  const { user, profile } = await requireAdmin();
  const id = target(fd);
  if (!id) return fail(fd, "User not found.");
  if (id === user.id) return fail(fd, "Use 'Change password' in your account for your own password.");
  if (await isOwner(id)) return fail(fd, "This account can't be changed.");

  const password = tempPassword();
  const admin = createAdminClient();
  const { error } = await admin.auth.admin.updateUserById(id, { password });
  if (error) return fail(fd, "Could not reset the password. Please try again.");
  await admin.from("audit_logs").insert({ actor_id: user.id, action: "reset_password", table_name: "profiles", record_id: id });
  const who = await nameOf(id);
  after(() => alertOwner("🔑 Password reset", `${who}'s password was reset by ${profile.full_name}`));
  return { ok: `New password: ${password}` };
}

export async function deleteAccount(_: FormState, fd: FormData): Promise<FormState> {
  const { user, profile } = await requireAdmin();
  const id = target(fd);
  if (!id) return fail(fd, "User not found.");
  if (id === user.id) return fail(fd, "You can't delete your own account.");
  if (await isOwner(id)) return fail(fd, "This account can't be changed.");
  if (text(fd, "confirm", 20) !== "DELETE") return fail(fd, "Type DELETE in capital letters to confirm.");

  const admin = createAdminClient();
  const who = await nameOf(id);
  const { error } = await admin.auth.admin.deleteUser(id);
  if (error) return fail(fd, "Could not delete the account. Please try again.");
  await admin.from("audit_logs").insert({ actor_id: user.id, action: "delete_account", table_name: "profiles", record_id: id });
  after(() => alertOwner("🗑 Account deleted", `${who} was deleted by ${profile.full_name}`));
  refresh();
  redirect("/admin/residents");
}

export async function deleteHousehold(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const id = String(fd.get("household_id") ?? "");
  if (!UUID_RE.test(id)) return fail(fd, "House not found.");
  if (text(fd, "confirm", 20) !== "DELETE") return fail(fd, "Type DELETE in capital letters to confirm.");
  const { data, error } = await supabase.from("households").delete().eq("id", id).select("id").maybeSingle();
  if (error || !data) return fail(fd, "Could not delete this house.");
  refresh();
  redirect("/admin/households");
}
