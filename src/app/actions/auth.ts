"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { homeFor } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailForAll, readEmail, sendCodeEmail, VERIFY_COOKIE } from "@/lib/email";
import { checkPassword, mobileToLoginEmail, readMobile, MOBILE_ERROR, text, fail } from "@/lib/validate";
import type { FormState, Profile } from "@/lib/types";

function friendlyAuthError(e: { code?: string; message: string; status?: number }) {
  console.error("[auth]", e.code, e.status, e.message);
  const msg = e.message.toLowerCase();
  if (e.status === 429 || e.code === "over_request_rate_limit")
    return "Too many attempts. Please wait a few minutes and try again.";
  if (e.code === "user_already_exists" || msg.includes("already registered"))
    return "This mobile number is already registered. Please log in instead.";
  if (msg.includes("database error saving new user") || e.code === "unexpected_failure")
    return "Registration failed. The invite code may be wrong, already used, expired, or made for a different mobile number. Please ask the committee for a new code.";
  if (e.code === "weak_password") return "Please choose a stronger password.";
  return "Something went wrong. Please try again.";
}

export async function register(_: FormState, fd: FormData): Promise<FormState> {
  const full_name = text(fd, "full_name", 100);
  const mobile = readMobile(fd, "mobile");
  const password = String(fd.get("password") ?? "");
  const confirm = String(fd.get("confirm") ?? "");
  const invite_code = text(fd, "invite_code", 50).replace(/\s/g, "").toUpperCase();

  if (full_name.length < 2) return fail(fd, "Please enter your full name.");
  if (!mobile) return fail(fd, MOBILE_ERROR);
  const pwError = checkPassword(password);
  if (pwError) return fail(fd, pwError);
  if (password !== confirm) return fail(fd, "The two passwords don't match.");
  const askEmail = emailForAll();
  const email = askEmail ? readEmail(fd.get("email")) : null;
  if (askEmail && !email) return fail(fd, "Please enter a correct email address (for password reset).");
  if (!invite_code) return fail(fd, "Please enter your invite code.");
  if (fd.get("consent") !== "on") return fail(fd, "Please tick the consent box to continue.");

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: mobileToLoginEmail(mobile),
    password,
    options: { data: { full_name, mobile, invite_code, consent: true } },
  });
  if (error) return fail(fd, friendlyAuthError(error));
  if (!data.session) return { ok: "Registered! Please log in with your mobile number and password." };

  // Send the 6-digit code to confirm their recovery email (they type it on the next screen)
  if (email && data.user) {
    const { data: code } = await createAdminClient().rpc("sys_email_code_create", { p_user: data.user.id, p_purpose: "verify", p_email: email });
    if (typeof code === "string" && /^\d{6}$/.test(code) && (await sendCodeEmail(email, code, "verify")))
      (await cookies()).set(VERIFY_COOKIE, email, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 15 * 60, path: "/" });
  }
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
  const full_name = text(fd, "full_name", 100);
  if (full_name.length < 2) return fail(fd, "Please enter your full name.");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { error } = await supabase.from("profiles").update({ full_name }).eq("id", user.id);
  if (error) return fail(fd, "Could not save. Please try again.");
  revalidatePath("/home", "layout");
  return { ok: "Name updated." };
}
