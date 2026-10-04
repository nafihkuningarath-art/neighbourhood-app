"use client";

import Link from "next/link";
import { startTransition, useActionState, useRef, useState } from "react";
import { completeRegistration, login, register } from "@/app/actions/auth";
import { HouseFields } from "./HouseholdForm";
import { PersonFields } from "./PersonFields";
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

const STEPS = ["Account", "About you", "Your house", "Send"];

/**
 * Registration in 4 short steps. Everything is checked on the phone at each step, and the
 * form is sent only at the end (so nothing is saved until the person has filled it all in).
 * mode "complete": for someone already registered whose details didn't save (no account step).
 */
export function RegisterForm({ askEmail = false, mode = "register", cities = [] }: {
  askEmail?: boolean; mode?: "register" | "complete"; cities?: string[];
}) {
  const [state, formAction, pending] = useActionState(mode === "register" ? register : completeRegistration, undefined);
  const first = mode === "register" ? 0 : 1;
  const [step, setStep] = useState(first);
  const formRef = useRef<HTMLFormElement>(null);
  const { v } = useFieldValues(undefined);
  const errorStep = state?.values?.__step ? Number(state.values.__step) : null;

  function section(i: number) {
    return formRef.current?.querySelector<HTMLElement>(`[data-step="${i}"]`) ?? null;
  }
  /** First field in a step that isn't filled in correctly */
  function firstInvalid(i: number) {
    const el = section(i);
    if (!el) return null;
    const fields = el.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea");
    for (const f of fields) if (!f.disabled && !f.checkValidity()) return f;
    if (i === 0) {
      const pw = formRef.current?.querySelector<HTMLInputElement>("#password");
      const cf = formRef.current?.querySelector<HTMLInputElement>("#confirm");
      if (pw && cf) {
        cf.setCustomValidity(pw.value === cf.value ? "" : "The two passwords don't match.");
        if (!cf.checkValidity()) return cf;
      }
    }
    return null;
  }
  function show(i: number, bad?: HTMLElement | null) {
    setStep(i);
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (bad) setTimeout(() => (bad as HTMLInputElement).reportValidity?.(), 80);
  }
  function next() {
    const bad = firstInvalid(step);
    if (bad) { (bad as HTMLInputElement).reportValidity(); return; }
    show(step + 1);
  }
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    for (let i = first; i < STEPS.length; i++) {
      const bad = firstInvalid(i);
      if (bad) { show(i, bad); return; }
    }
    const fd = new FormData(e.currentTarget);
    startTransition(() => formAction(fd));
  }

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="space-y-5">
      <ol className="grid gap-2" style={{ gridTemplateColumns: `repeat(${STEPS.length - first}, minmax(0, 1fr))` }}>
        {STEPS.slice(first).map((label, j) => {
          const i = j + first;
          return (
            <li key={label} className="text-center">
              <span className={`mx-auto mb-1 block h-1.5 rounded-full transition-colors duration-500 ${i <= step ? "bg-brand-700" : "bg-slate-200"}`} />
              <span className={`text-[11px] font-semibold ${i === step ? "text-brand-800" : "text-slate-400"}`}>{label}</span>
            </li>
          );
        })}
      </ol>

      {mode === "register" && (
        <div data-step="0" hidden={step !== 0} className="animate-rise space-y-4">
          <div>
            <label className="label" htmlFor="full_name">Your full name</label>
            <input id="full_name" name="full_name" autoComplete="name" required minLength={2} maxLength={100}
              className="input" placeholder="e.g. Ahmed Kunhi Muhammed" />
          </div>
          <PhoneInput id="mobile" name="mobile" label="Mobile number" autoComplete="username" required
            hint="You will log in with this number. Each number can be registered only once." />
          {askEmail && (
            <div>
              <label className="label" htmlFor="email">Email (for password reset)</label>
              <input id="email" name="email" type="email" required maxLength={120} autoComplete="email" inputMode="email"
                className="input" placeholder="yourname@gmail.com" />
              <p className="mt-1 text-xs text-slate-500">If you forget your password, a code comes here. No email? Use a family member&apos;s Gmail.</p>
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
              className="input uppercase tracking-wider" placeholder="e.g. PZ-XXXX-XXXX" />
            <p className="mt-1 text-xs text-slate-500">The invite code the committee gave you.</p>
          </div>
        </div>
      )}

      <div data-step="1" hidden={step !== 1} className="animate-rise">
        <p className="mb-4 text-sm text-slate-600">Your own details. You can add your family members after approval.</p>
        <PersonFields v={(n, f) => (n === "relation" ? "Head of family" : v(n, f))} relationLabel="You are the… (in your family)" cities={cities} />
      </div>

      <div data-step="2" hidden={step !== 2} className="animate-rise">
        <p className="mb-4 text-sm text-slate-600">Where your family lives.</p>
        <HouseFields v={v} />
      </div>

      <div data-step="3" hidden={step !== 3} className="animate-rise space-y-4">
        <div className="rounded-2xl bg-brand-50 p-4 text-sm text-brand-900">
          <p className="font-semibold">What happens next</p>
          <ol className="mt-1 list-decimal space-y-0.5 pl-5">
            <li>A committee admin checks your details, photo and ID.</li>
            <li>They may call you to confirm.</li>
            <li>After approval, you can log in and add your family members.</li>
          </ol>
        </div>
        <label className="flex items-start gap-3 rounded-2xl bg-surface p-3.5 text-sm text-slate-700 ring-1 ring-slate-200">
          <input type="checkbox" name="consent" required className="mt-0.5 size-5 shrink-0 accent-brand-700" />
          <span>
            I agree to share my family&apos;s details, photos and ID proof with the neighbourhood committee. Only approved
            committee admins and the app&apos;s technical administrator (for security) can see them. I can ask for my data
            to be deleted at any time.
          </span>
        </label>
      </div>

      {state?.error && (
        <div className="space-y-2">
          <FormMessage state={{ error: state.error }} />
          {errorStep !== null && errorStep !== step && (
            <button type="button" className="text-sm font-semibold text-brand-700" onClick={() => show(errorStep)}>
              Go to “{STEPS[errorStep]}” to fix it →
            </button>
          )}
        </div>
      )}
      {state?.ok && <FormMessage state={{ ok: state.ok }} />}

      <div className="flex gap-3">
        {step > first && (
          <button type="button" className="btn-secondary flex-1" onClick={() => show(step - 1)} disabled={pending}>Back</button>
        )}
        {step < STEPS.length - 1
          ? <button type="button" className="btn-primary flex-[2]" onClick={next}>Next</button>
          : <button type="submit" disabled={pending} className="btn-primary flex-[2]">{pending ? "Sending…" : mode === "register" ? "Register" : "Send details"}</button>}
      </div>
      {mode === "register" && (
        <p className="text-center text-sm text-slate-600">
          Already registered? <Link href="/login" className="font-semibold text-brand-700">Log in</Link>
        </p>
      )}
    </form>
  );
}
