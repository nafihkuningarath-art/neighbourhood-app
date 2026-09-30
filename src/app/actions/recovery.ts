"use server";

import { after } from "next/server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { requireAccount } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailEnabled, maskEmail, readEmail, sendCodeEmail, VERIFY_COOKIE } from "@/lib/email";
import { alertOwner } from "@/lib/owner";
import { checkPassword, fail, MOBILE_ERROR, readMobile } from "@/lib/validate";
import type { FormState } from "@/lib/types";

const OFF = "Email codes are not switched on yet. Please ask the committee.";

/* --------------------- Adding a recovery email (logged in) --------------------- */

export async function sendVerifyCode(_: FormState, fd: FormData): Promise<FormState> {
  const { user } = await requireAccount();
  if (!emailEnabled()) return { error: OFF };
  const email = readEmail(fd.get("email"));
  if (!email) return fail(fd, "Please enter a correct email address.");
  const { data: code } = await createAdminClient().rpc("sys_email_code_create", { p_user: user.id, p_purpose: "verify", p_email: email });
  if (code === "rate_limited") return fail(fd, "Too many codes. Please wait an hour and try again.");
  if (typeof code !== "string" || !(await sendCodeEmail(email, code, "verify")))
    return fail(fd, "Could not send the email. Please check the address and try again.");
  return { ok: "sent", values: { email, step: "code", __t: String(Date.now()) } };
}

export async function confirmVerifyCode(_: FormState, fd: FormData): Promise<FormState> {
  const { user } = await requireAccount();
  const admin = createAdminClient();
  const { data } = await admin.rpc("sys_email_code_check", { p_user: user.id, p_purpose: "verify", p_code: String(fd.get("code") ?? "") });
  const r = (data ?? {}) as { status?: string; email?: string };
  if (r.status !== "ok" || !r.email) {
    const msg = r.status === "wrong" ? "Wrong code. Please check the email and try again."
      : r.status === "locked" ? "Too many wrong tries. Please ask for a new code."
      : "This code has expired. Please ask for a new code.";
    return { error: msg, values: { email: String(fd.get("email") ?? ""), step: r.status === "wrong" ? "code" : "email", __t: String(Date.now()) } };
  }
  await admin.rpc("sys_recovery_email_set", { p_user: user.id, p_email: r.email });
  (await cookies()).delete(VERIFY_COOKIE);
  revalidatePath("/home", "layout");
  revalidatePath("/admin");
  revalidatePath("/pending");
  return { ok: `Saved. If you forget your password, a code will be sent to ${maskEmail(r.email)}.` };
}

export async function removeRecoveryEmail(): Promise<FormState> {
  const { user } = await requireAccount();
  await createAdminClient().rpc("sys_recovery_email_remove", { p_user: user.id });
  revalidatePath("/home", "layout");
  revalidatePath("/admin");
  return { ok: "Recovery email removed." };
}

/* ------------------------ Forgot password (logged out) ------------------------ */

const SAME_ANSWER = "If this number has a recovery email, a 6-digit code has been sent to it. Check your inbox and spam folder.";

async function accountFor(mobile: string) {
  const admin = createAdminClient();
  const { data: p } = await admin.from("profiles").select("id, full_name, status, is_active").eq("mobile", mobile).maybeSingle();
  if (!p || p.status !== "approved" || !p.is_active) return null;
  const { data: email } = await admin.rpc("sys_recovery_email_get", { p_user: p.id });
  return { ...p, email: typeof email === "string" ? email : null };
}

export async function requestReset(_: FormState, fd: FormData): Promise<FormState> {
  if (!emailEnabled()) return { error: OFF };
  const mobile = readMobile(fd, "mobile");
  if (!mobile) return fail(fd, MOBILE_ERROR);
  const acc = await accountFor(mobile);
  if (acc?.email) {
    const { data: code } = await createAdminClient().rpc("sys_email_code_create", { p_user: acc.id, p_purpose: "reset", p_email: acc.email });
    if (typeof code === "string" && /^\d{6}$/.test(code)) await sendCodeEmail(acc.email, code, "reset");
  }
  // Same answer every time, so nobody can find out which numbers are registered
  return { ok: SAME_ANSWER, values: { mobile: String(fd.get("mobile") ?? ""), mobile_country: String(fd.get("mobile_country") ?? ""), step: "code", __t: String(Date.now()) } };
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
  const status = ((data ?? {}) as { status?: string }).status;
  if (status !== "ok") {
    if (status === "locked") after(() => alertOwner("⚠️ Password reset blocked", `5 wrong email codes for ${acc.full_name}`));
    return { error: status === "locked" ? "Too many wrong tries. Please ask for a new code." : "Wrong or expired code.", values: keep };
  }
  const { error } = await admin.auth.admin.updateUserById(acc.id, { password });
  if (error) return { error: "Could not change the password. Please try again.", values: keep };
  await admin.from("audit_logs").insert({ actor_id: acc.id, action: "reset_password_email", table_name: "profiles", record_id: acc.id });
  return { ok: "done" };
}
