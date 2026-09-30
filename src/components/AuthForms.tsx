"use client";

import Link from "next/link";
import { useActionState } from "react";
import { login, register } from "@/app/actions/auth";
import { FormMessage } from "./FormMessage";
import { PasswordInput } from "./PasswordInput";
import { PhoneInput } from "./PhoneInput";
import { useFieldValues } from "./useFieldValues";

export function LoginForm({ notice, emailReset = false }: { notice?: string; emailReset?: boolean }) {
  const [state, action, pending] = useActionState(login, notice ? { ok: notice } : undefined);
  const { key, v } = useFieldValues(state);
  return (
    <form key={key} action={action} className="space-y-4">
      <PhoneInput id="mobile" name="mobile" label="Mobile number" autoComplete="username" required
        defaultCountry={v("mobile_country")} defaultValue={v("mobile")} />
      <div>
        <label className="label" htmlFor="password">Password</label>
        <PasswordInput id="password" name="password" autoComplete="current-password" required />
      </div>
      <FormMessage state={state} />
      <button disabled={pending} className="btn-primary w-full">{pending ? "Logging in…" : "Log in"}</button>
      <p className="text-center text-sm text-slate-600">
        {emailReset
          ? <Link href="/forgot" className="font-semibold text-brand-700">Forgot password?</Link>
          : "Forgot password? Ask the committee admin to reset it."}
      </p>
      <p className="text-center text-sm text-slate-600">
        New here? <Link href="/register" className="font-semibold text-brand-700">Register your family</Link>
      </p>
    </form>
  );
}

export function RegisterForm({ askEmail = false }: { askEmail?: boolean }) {
  const [state, action, pending] = useActionState(register, undefined);
  const { key, v } = useFieldValues(state);
  return (
    <form key={key} action={action} className="space-y-4">
      <div>
        <label className="label" htmlFor="full_name">Your full name</label>
        <input id="full_name" name="full_name" autoComplete="name" required minLength={2} maxLength={100}
          className="input" placeholder="e.g. Ahmed K" defaultValue={v("full_name")} />
      </div>
      <PhoneInput id="mobile" name="mobile" label="Mobile number" autoComplete="username" required
        defaultCountry={v("mobile_country")} defaultValue={v("mobile")} hint="You will log in with this number." />
      {askEmail && (
        <div>
          <label className="label" htmlFor="email">Email (for password reset)</label>
          <input id="email" name="email" type="email" required maxLength={120} autoComplete="email" inputMode="email"
            className="input" placeholder="yourname@gmail.com" defaultValue={v("email")} />
          <p className="mt-1 text-xs text-slate-500">
            If you forget your password, a code comes here. No email? Use a family member&apos;s Gmail. Only you can see it.
          </p>
        </div>
      )}
      <div>
        <label className="label" htmlFor="password">Create a password</label>
        <PasswordInput id="password" name="password" autoComplete="new-password" required minLength={8} />
        <p className="mt-1 text-xs text-slate-500">At least 8 characters, with a letter and a number.</p>
      </div>
      <div>
        <label className="label" htmlFor="confirm">Type the password again</label>
        <PasswordInput id="confirm" name="confirm" autoComplete="new-password" required minLength={8} />
      </div>
      <div>
        <label className="label" htmlFor="invite_code">Invite code</label>
        <input id="invite_code" name="invite_code" required autoComplete="off" autoCapitalize="characters"
          className="input uppercase tracking-wider" placeholder="e.g. PZ-XXXX-XXXX" defaultValue={v("invite_code")} />
        <p className="mt-1 text-xs text-slate-500">The invite code the committee gave you.</p>
      </div>
      <label className="flex items-start gap-3 rounded-xl bg-brand-50 p-3.5 text-sm text-slate-700">
        <input type="checkbox" name="consent" required defaultChecked={v("consent") === "on"} className="mt-0.5 size-5 shrink-0 accent-brand-700" />
        <span>
          I agree to share my family&apos;s details with the neighbourhood committee. Only approved committee
          admins and the app&apos;s technical administrator (for security) can see them. I can ask for my data
          to be deleted at any time.
        </span>
      </label>
      <FormMessage state={state} />
      <button disabled={pending} className="btn-primary w-full">{pending ? "Registering…" : "Register"}</button>
      <p className="text-center text-sm text-slate-600">
        Already registered? <Link href="/login" className="font-semibold text-brand-700">Log in</Link>
      </p>
    </form>
  );
}
