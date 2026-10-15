"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { homeFor, requireAccount } from "@/lib/auth";
import { readRegistrationDetails, saveRegistrationDetails } from "@/lib/registration";
import { createAdminClient } from "@/lib/supabase/admin";
import { addRecoveryEmail, emailForAll, readEmail, sendCodeEmail, VERIFY_COOKIE } from "@/lib/email";
import { APP_NAME } from "@/lib/config";
import { syncMemberNames } from "@/lib/name-sync";
import { checkPassword, mobileToLoginEmail, nameTakenMessage, nameTakenText, readMobile, readName, MOBILE_ERROR, text, fail } from "@/lib/validate";
import type { FormState, Profile } from "@/lib/types";

function friendlyAuthError(e: { code?: string; message: string; status?: number }) {
  console.error("[auth]", e.code, e.status, e.message);
  const msg = e.message.toLowerCase();
  if (e.status === 429 || e.code === "over_request_rate_limit")
    return "Too many attempts. Please wait a few minutes and try again.";
  if (e.code === "user_already_exists" || msg.includes("already registered"))
    return "This mobile number is already registered. Please log in instead.";
  if (msg.includes("database error saving new user") || e.code === "unexpected_failure")
    return "Registration failed. The invite code may be wrong or expired, or this number is already added in a family. Please check with the committee.";
  if (e.code === "weak_password") return "Please choose a stronger password.";
  return "Something went wrong. Please try again.";
}

/** Error that also tells the form which step to go back to (0 account, 1 about you, 2 house, 3 send) */
function failAt(fd: FormData, error: string, step: number): FormState {
  const f = fail(fd, error);
  return { ...f, values: { ...f.values, __step: String(step) } };
}

/**
 * Registration: account (with recovery email) + your details (photo, work) + your house, all checked
 * BEFORE the account is made. Then it waits for admin approval.
 */
export async function register(_: FormState, fd: FormData): Promise<FormState> {
  const name = readName(fd);
  const mobile = readMobile(fd, "mobile");
  const password = String(fd.get("password") ?? "");
  const confirm = String(fd.get("confirm") ?? "");
  const invite_code = text(fd, "invite_code", 50).replace(/\s/g, "").toUpperCase();

  if ("error" in name) return failAt(fd, name.error, 0);
  const full_name = name.full_name;
  if (!mobile) return failAt(fd, MOBILE_ERROR, 0);
  const email = readEmail(fd.get("email"));
  if (!email) return failAt(fd, "Please enter your correct Gmail / email address (it is used to reset your password).", 0);
  const pwError = checkPassword(password);
  if (pwError) return failAt(fd, pwError, 0);
  if (password !== confirm) return failAt(fd, "The two passwords don't match.", 0);
  if (!invite_code) return failAt(fd, "Please enter your invite code.", 0);

  const details = await readRegistrationDetails(fd);
  if ("error" in details) return failAt(fd, details.error, details.step);
  if (fd.get("consent") !== "on") return failAt(fd, "Please tick the consent box to continue.", 3);

  // The same full name can be registered only once (checked BEFORE the account is created)
  const { data: nameTaken } = await createAdminClient().rpc("sys_name_taken", { p_name: details.data.self.full_name });
  if (nameTaken) return failAt(fd, nameTakenText(), 0);

  // A number already added in a family can't register again
  const { count } = await createAdminClient().from("members").select("id", { count: "exact", head: true }).eq("mobile", mobile);
  if (count) return failAt(fd, `This mobile number is already added in a family on ${APP_NAME}. Each number can be used only once.`, 0);

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: mobileToLoginEmail(mobile),
    password,
    options: { data: { full_name, mobile, invite_code, consent: true } },
  });
  if (error) return failAt(fd, friendlyAuthError(error), 0);
  if (!data.session || !data.user) return { ok: "Registered! Please log in with your mobile number and password." };

  const saved = await saveRegistrationDetails(data.user.id, mobile, details.data);

  // Save the recovery email now. Once email codes reach everyone (our own domain), a 6-digit code is
  // also sent so they can confirm it on the next screen (only confirmed emails get reset codes).
  await addRecoveryEmail(data.user.id, email, false);
  if (emailForAll()) {
    const { data: code } = await createAdminClient().rpc("sys_email_code_create", { p_user: data.user.id, p_purpose: "verify", p_email: email });
    if (typeof code === "string" && /^\d{6}$/.test(code) && (await sendCodeEmail(email, code, "verify")))
      (await cookies()).set(VERIFY_COOKIE, email, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 15 * 60, path: "/" });
  }
  redirect("error" in saved ? "/pending?retry=1" : "/pending");
}

/** Waiting for approval but the details didn't save the first time: fill them in again */
export async function completeRegistration(_: FormState, fd: FormData): Promise<FormState> {
  const { user, profile } = await requireAccount();
  if (profile.status !== "pending") redirect(homeFor(profile));
  const details = await readRegistrationDetails(fd);
  if ("error" in details) return failAt(fd, details.error, details.step);
  const saved = await saveRegistrationDetails(user.id, profile.mobile, details.data);
  if ("error" in saved) return failAt(fd, saved.error, 2);
  // the name typed here (as on the ID) also becomes the account name
  await createAdminClient().from("profiles").update({ full_name: details.data.self.full_name }).eq("id", user.id);
  revalidatePath("/pending");
  redirect("/pending");
}

export async function login(_: FormState, fd: FormData): Promise<FormState> {
  const mobile = readMobile(fd, "mobile");
  const password = String(fd.get("password") ?? "");
  if (mobile === null || !password) return fail(fd, "Please enter your mobile number and password.");
  if (!mobile) return fail(fd, MOBILE_ERROR);

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: mobileToLoginEmail(mobile),
    password,
  });
  if (error) {
    if (error.status === 429) return fail(fd, "Too many attempts. Please wait a few minutes and try again.");
    return fail(fd, "Wrong mobile number or password.");
  }

  const { data: profile } = await supabase
    .from("profiles").select("*").eq("id", data.user.id).maybeSingle<Profile>();
  redirect(homeFor(profile ?? null));
}

export async function logout(fd?: FormData) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  const reason = fd?.get("reason");
  redirect(reason === "idle" ? "/login?reason=idle" : "/login");
}

export async function changePassword(_: FormState, fd: FormData): Promise<FormState> {
  const current = String(fd.get("current") ?? "");
  const next = String(fd.get("password") ?? "");
  const confirm = String(fd.get("confirm") ?? "");
  const pwError = checkPassword(next);
  if (pwError) return fail(fd, pwError);
  if (next !== confirm) return fail(fd, "The two new passwords don't match.");
  if (next === current) return fail(fd, "The new password must be different from the old one.");

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");

  const check = await supabase.auth.signInWithPassword({ email: user.email, password: current });
  if (check.error) return fail(fd, "Your current password is wrong.");

  const { error } = await supabase.auth.updateUser({ password: next });
  if (error) return fail(fd, friendlyAuthError(error));
  return { ok: "Password changed." };
}

export async function updateMyName(_: FormState, fd: FormData): Promise<FormState> {
  const name = readName(fd);
  if ("error" in name) return fail(fd, name.error);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: me } = await supabase.from("profiles").select("mobile").eq("id", user.id).maybeSingle();
  // my own family record first: the same full name can be registered only once
  const { data: house } = await supabase.from("households").select("id").eq("owner_id", user.id).maybeSingle();
  if (house && me?.mobile) {
    const { error: mErr } = await supabase.from("members")
      .update({ full_name: name.full_name, first_name: name.first_name, last_name: name.last_name })
      .eq("household_id", house.id).eq("mobile", me.mobile);
    if (mErr) return fail(fd, nameTakenMessage(mErr) ?? "Could not save. Please try again.");
  }
  const { error } = await supabase.from("profiles").update({ full_name: name.full_name }).eq("id", user.id);
  if (error) return fail(fd, "Could not save. Please try again.");
  // the same person may also be a family member in another house: update that record too
  await syncMemberNames(me?.mobile, name);
  revalidatePath("/home", "layout");
  revalidatePath("/admin", "layout");
  return { ok: "Name updated." };
}
