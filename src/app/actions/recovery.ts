"use server";

import { after } from "next/server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { requireAccount } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  addRecoveryEmail, emailEnabled, emailForAll, maskEmail, MAX_RECOVERY_EMAILS, readEmail, recoveryEmails, sendCodeEmail, VERIFY_COOKIE,
} from "@/lib/email";
import { callerIp, underLimit } from "@/lib/limit";
import { alertOwner } from "@/lib/owner";
import { checkPassword, fail, MOBILE_ERROR, readMobile } from "@/lib/validate";
import type { FormState } from "@/lib/types";

const OFF = "Email codes are not switched on yet. Please ask the committee.";

/* ------------------ Recovery emails (logged in): add / confirm / remove ------------------ */

/**
 * Add another recovery email, or confirm one already saved.
 * When email codes reach everyone, a 6-digit code is sent first. Until then the email is saved as
 * "not confirmed yet" (it gets confirmed later with a code).
 */
export async function sendVerifyCode(_: FormState, fd: FormData): Promise<FormState> {
  const { user } = await requireAccount();
  const email = readEmail(fd.get("email"));
  if (!email) return fail(fd, "Please enter a correct email address.");
  const list = await recoveryEmails(user.id);
  const already = list.find((r) => r.email === email);
  if (already?.confirmed) return fail(fd, "This email is already saved and confirmed.");
  if (!already && list.length >= MAX_RECOVERY_EMAILS)
    return fail(fd, `You can keep ${MAX_RECOVERY_EMAILS} recovery emails. Remove one first.`);

  if (!emailForAll()) {
    if (already) return fail(fd, "Email codes are not switched on yet. You can confirm this email later.");
    const r = await addRecoveryEmail(user.id, email, false);
    if (r !== "ok") return fail(fd, r === "full" ? `You can keep ${MAX_RECOVERY_EMAILS} recovery emails.` : "Could not save. Please try again.");
    revalidatePath("/home", "layout");
    revalidatePath("/admin");
    return { ok: `Saved ${maskEmail(email)}. You will confirm it with a code when email codes are switched on.` };
  }

  const { data: code } = await createAdminClient().rpc("sys_email_code_create", { p_user: user.id, p_purpose: "verify", p_email: email });
  if (code === "rate_limited") return fail(fd, "Too many codes. Please wait an hour and try again.");
  if (typeof code !== "string" || !(await sendCodeEmail(email, code, "verify")))
    return fail(fd, "Could not send the email. Please check the address and try again.");
  return { ok: "sent", values: { email, step: "code", __t: String(Date.now()) } };
}

export async function confirmVerifyCode(_: FormState, fd: FormData): Promise<FormState> {
  const { user } = await requireAccount();
  const { data } = await createAdminClient().rpc("sys_email_code_check", { p_user: user.id, p_purpose: "verify", p_code: String(fd.get("code") ?? "") });
  const r = (data ?? {}) as { status?: string; email?: string };
  if (r.status !== "ok" || !r.email) {
    const msg = r.status === "wrong" ? "Wrong code. Please check the email and try again."
      : r.status === "locked" ? "Too many wrong tries. Please ask for a new code."
      : "This code has expired. Please ask for a new code.";
    return { error: msg, values: { email: String(fd.get("email") ?? ""), step: r.status === "wrong" ? "code" : "email", __t: String(Date.now()) } };
  }
  const saved = await addRecoveryEmail(user.id, r.email, true);
  if (saved === "full") return { error: `You can keep ${MAX_RECOVERY_EMAILS} recovery emails. Remove one first.` };
  if (saved === "error") return { error: "Could not save. Please try again." };
  (await cookies()).delete(VERIFY_COOKIE);
  revalidatePath("/home", "layout");
  revalidatePath("/admin");
  revalidatePath("/pending");
  return { ok: `Confirmed. If you forget your password, a code will be sent to ${maskEmail(r.email)}.` };
}

/** Removes one recovery email (at least one must stay) */
export async function removeRecoveryEmail(_: FormState, fd: FormData): Promise<FormState> {
  const { user } = await requireAccount();
  const email = readEmail(fd.get("email"));
  const list = await recoveryEmails(user.id);
  if (!email || !list.some((r) => r.email === email)) return { error: "Email not found." };
  if (list.length <= 1) return { error: "Keep at least one recovery email. Add another one first, then remove this." };
  await createAdminClient().rpc("sys_recovery_email_drop", { p_user: user.id, p_email: email });
  revalidatePath("/home", "layout");
  revalidatePath("/admin");
  return { ok: "Recovery email removed." };
}

/* ------------------------ Forgot password (logged out) ------------------------ */

const TRIES_PER_HOUR = 20; // per phone / internet connection, so nobody can try number after number

async function accountFor(mobile: string) {
  const admin = createAdminClient();
  const { data: p } = await admin.from("profiles").select("id, full_name, status, is_active").eq("mobile", mobile).maybeSingle();
  if (!p || p.status !== "approved" || !p.is_active) return null;
  // Reset codes go to CONFIRMED recovery emails. People who registered before emails were confirmed have none,
  // so their code goes to the email they saved at registration.
  const all = await recoveryEmails(p.id);
  const confirmed = all.filter((r) => r.confirmed).map((r) => r.email);
  const unconfirmed = all.filter((r) => !r.confirmed).map((r) => r.email);
  return { ...p, emails: confirmed.length || !emailForAll() ? confirmed : unconfirmed, unconfirmed };
}

export async function requestReset(_: FormState, fd: FormData): Promise<FormState> {
  if (!emailEnabled()) return { error: OFF };
  const mobile = readMobile(fd, "mobile");
  if (!mobile) return fail(fd, MOBILE_ERROR);
  if (!(await underLimit("forgot", await callerIp(), TRIES_PER_HOUR))) return fail(fd, "Too many tries. Please wait an hour, or ask the committee admin to reset your password.");
  const acc = await accountFor(mobile);
  const hidden = (list: string[]) => list.map(maskEmail).join(" and ");
  if (!acc?.emails.length) {
    if (acc?.unconfirmed.length)
      return fail(fd, `No code was sent. Your saved email ${hidden(acc.unconfirmed)} is not confirmed yet. Please ask the committee admin to reset your password.`);
    return fail(fd, "No code was sent. We could not find a recovery email for this number. Please check the number, or ask the committee admin to reset your password.");
  }
  const { data: code } = await createAdminClient().rpc("sys_email_code_create", { p_user: acc.id, p_purpose: "reset", p_email: acc.emails[0] });
  if (code === "rate_limited") return fail(fd, `Codes were already sent to ${hidden(acc.emails)} 3 times. Please check your inbox and spam folder, or try again after an hour.`);
  if (typeof code !== "string" || !/^\d{6}$/.test(code)) return fail(fd, "Something went wrong. Please try again.");
  const results = await Promise.all(acc.emails.map((e) => sendCodeEmail(e, code, "reset")));
  const sentTo = acc.emails.filter((_e, i) => results[i]);
  if (!sentTo.length) return fail(fd, `We could not send the email to ${hidden(acc.emails)} right now. Please try again later, or ask the committee admin to reset your password.`);
  // The person sees (partly hidden) which email got the code
  return { ok: `We sent a 6-digit code to ${hidden(sentTo)}. Not in the inbox? Open the Spam folder and tap "Not spam". It works for 10 minutes.`, values: { mobile: String(fd.get("mobile") ?? ""), mobile_country: String(fd.get("mobile_country") ?? ""), step: "code", __t: String(Date.now()) } };
}

export async function resetWithCode(_: FormState, fd: FormData): Promise<FormState> {
  if (!emailEnabled()) return { error: OFF };
  const keep = { mobile: String(fd.get("mobile") ?? ""), mobile_country: String(fd.get("mobile_country") ?? ""), step: "code", __t: String(Date.now()) };
  const mobile = readMobile(fd, "mobile");
  const password = String(fd.get("password") ?? "");
  const pwError = checkPassword(password);
  if (!mobile) return { error: MOBILE_ERROR, values: keep };
  if (pwError) return { error: pwError, values: keep };
  if (password !== String(fd.get("confirm") ?? "")) return { error: "The two passwords don't match.", values: keep };

  const acc = await accountFor(mobile);
  if (!acc) return { error: "Wrong or expired code.", values: keep };
  const admin = createAdminClient();
  const { data } = await admin.rpc("sys_email_code_check", { p_user: acc.id, p_purpose: "reset", p_code: String(fd.get("code") ?? "") });
  const { status, email } = (data ?? {}) as { status?: string; email?: string };
  if (status !== "ok") {
    if (status === "locked") after(() => alertOwner("⚠️ Password reset blocked", `5 wrong email codes for ${acc.full_name}`));
    return { error: status === "locked" ? "Too many wrong tries. Please ask for a new code." : "Wrong or expired code.", values: keep };
  }
  const { error } = await admin.auth.admin.updateUserById(acc.id, { password });
  if (error) return { error: "Could not change the password. Please try again.", values: keep };
  // The code came from this inbox, so the email is now confirmed (only sure when it went to one email)
  if (email && acc.emails.length === 1 && acc.unconfirmed.includes(email)) await addRecoveryEmail(acc.id, email, true);
  await admin.from("audit_logs").insert({ actor_id: acc.id, action: "reset_password_email", table_name: "profiles", record_id: acc.id });
  return { ok: "done" };
}
