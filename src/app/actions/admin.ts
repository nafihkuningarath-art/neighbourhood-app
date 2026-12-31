"use server";

import { randomInt } from "node:crypto";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { removeHouseFiles, removePhotoFile } from "@/lib/people-files";
import { sendPush } from "@/lib/push";
import { alertOwner, isOwner } from "@/lib/owner";
import { addRecoveryEmail, MAX_RECOVERY_EMAILS, readEmail, recoveryEmails } from "@/lib/email";
import { text, UUID_RE, fail } from "@/lib/validate";
import type { FormState } from "@/lib/types";
import { APP_NAME } from "@/lib/config";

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
  if (message.includes("FAMILY_SIZE_MISSING")) return "This person has not said how many people live in their family yet. Ask them to add it first.";
  if (message.includes("FAMILY_INCOMPLETE")) return "Not all family members are added yet. You can approve only after everyone is added. Send them a reminder on WhatsApp.";
  if (message.includes("PROTECTED_ACCOUNT")) return "This account can't be changed.";
  if (message.includes("NOT_PENDING")) return "Only waiting registrations can be rejected. Use 'Turn account off' instead.";
  return "Something went wrong. Please try again.";
}

/** Admin accounts are managed only by the technical administrator */
async function isAdminAccount(id: string) {
  const { data } = await createAdminClient().from("profiles").select("role").eq("id", id).maybeSingle();
  return data?.role === "admin";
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
    title: `Welcome to ${APP_NAME} ✅`,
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
  if ((await isOwner(id)) || (await isAdminAccount(id))) return fail(fd, "This account can't be changed.");

  const password = tempPassword();
  const admin = createAdminClient();
  const { error } = await admin.auth.admin.updateUserById(id, { password });
  if (error) return fail(fd, "Could not reset the password. Please try again.");
  await admin.from("audit_logs").insert({ actor_id: user.id, action: "reset_password", table_name: "profiles", record_id: id });
  const who = await nameOf(id);
  after(() => alertOwner("🔑 Password reset", `${who}'s password was reset by ${profile.full_name}`));
  return { ok: `New password: ${password}` };
}

/** The admin checked the recovery email with the person: saves it (corrected if needed) as confirmed, so "Forgot password" works */
export async function fixRecoveryEmail(_: FormState, fd: FormData): Promise<FormState> {
  const { user, profile } = await requireAdmin();
  const id = target(fd);
  if (!id) return fail(fd, "User not found.");
  if (id === user.id) return fail(fd, "Use My family → Account for your own recovery email.");
  if ((await isOwner(id)) || (await isAdminAccount(id))) return fail(fd, "This account can't be changed.");
  const email = readEmail(fd.get("email"));
  if (!email) return fail(fd, "Please enter a correct email address.");

  const list = await recoveryEmails(id);
  const old = list.find((r) => r.email === readEmail(fd.get("old")));
  if (fd.get("old") && !old) return fail(fd, "This email was changed just now. Please open this page again.");
  const drop = (e: string) => createAdminClient().rpc("sys_recovery_email_drop", { p_user: id, p_email: e });
  const replacing = !!old && old.email !== email;
  const full = replacing && list.length >= MAX_RECOVERY_EMAILS; // no free place: the old one has to go first
  if (full) await drop(old.email);
  const saved = await addRecoveryEmail(id, email, true);
  if (saved !== "ok" && saved !== "exists") {
    if (full) await addRecoveryEmail(id, old.email, old.confirmed);
    return fail(fd, "Could not save the email. Please try again.");
  }
  if (replacing && !full) await drop(old.email);

  await createAdminClient().from("audit_logs").insert({ actor_id: user.id, action: "fix_recovery_email", table_name: "profiles", record_id: id });
  const who = await nameOf(id);
  after(() => alertOwner("✉️ Recovery email", `${who}'s recovery email was ${replacing || !old ? "changed" : "confirmed"} by ${profile.full_name}`));
  refresh();
  return { ok: "Saved" };
}

export async function deleteAccount(_: FormState, fd: FormData): Promise<FormState> {
  const { user, profile } = await requireAdmin();
  const id = target(fd);
  if (!id) return fail(fd, "User not found.");
  if (id === user.id) return fail(fd, "You can't delete your own account.");
  if ((await isOwner(id)) || (await isAdminAccount(id))) return fail(fd, "This account can't be changed.");
  if (text(fd, "confirm", 20) !== "DELETE") return fail(fd, "Type DELETE in capital letters to confirm.");

  const admin = createAdminClient();
  const who = await nameOf(id);
  const { data: house } = await admin.from("households").select("id").eq("owner_id", id).maybeSingle();
  const { error } = await admin.auth.admin.deleteUser(id);
  if (error) return fail(fd, "Could not delete the account. Please try again.");
  if (house) after(() => removeHouseFiles(house.id)); // their photos go too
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
  after(() => removeHouseFiles(id));
  refresh();
  redirect("/admin/households");
}

/**
 * Admin removes the photo of a family member. Not allowed for the person who registered
 * (their photo is compulsory). The face print is removed too.
 */
export async function removeMemberPhoto(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await requireAdmin();
  const memberId = String(fd.get("member_id") ?? "");
  if (!UUID_RE.test(memberId)) return fail(fd, "Member not found.");
  const admin = createAdminClient();
  const { data: m } = await admin.from("members").select("id, household_id, mobile, photo_path").eq("id", memberId).maybeSingle();
  if (!m) return fail(fd, "Member not found.");
  const { data: house } = await admin.from("households").select("owner:profiles(mobile)").eq("id", m.household_id).maybeSingle();
  const owner = (Array.isArray(house?.owner) ? house?.owner[0] : house?.owner) as { mobile: string } | null | undefined;
  if (!owner || (m.mobile && m.mobile === owner.mobile))
    return fail(fd, "The photo of the person who registered can't be removed.");
  if (!m.photo_path) return fail(fd, "This person has no photo.");
  const { error } = await admin.from("members").update({ photo_path: null }).eq("id", m.id);
  if (error) return fail(fd, "Could not remove the photo. Please try again.");
  await admin.from("member_face_prints").delete().eq("member_id", m.id);
  after(() => removePhotoFile(m.photo_path as string));
  await supabase.rpc("log_admin_action", { p_action: "remove_member_photo", p_record: m.id });
  revalidatePath("/admin", "layout");
  revalidatePath("/home", "layout");
  return { ok: "Photo removed." };
}
