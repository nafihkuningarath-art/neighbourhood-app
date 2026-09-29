"use client";

import Link from "next/link";
import { useActionState } from "react";
import { CircleCheck, Mail } from "lucide-react";
import { requestReset, resetWithCode } from "@/app/actions/recovery";
import { FormMessage } from "./FormMessage";
import { PasswordInput } from "./PasswordInput";
import { PhoneInput } from "./PhoneInput";
import { useFieldValues } from "./useFieldValues";

export function ForgotForm() {
  const [sent, askCode, asking] = useActionState(requestReset, undefined);
  const [done, reset, resetting] = useActionState(resetWithCode, undefined);
  const state = done ?? sent;
  const { key, v } = useFieldValues(state);

  if (done?.ok === "done")
    return (
      <div className="animate-rise space-y-4 text-center">
        <CircleCheck className="mx-auto size-14 animate-pop text-brand-700" />
        <p className="text-lg font-semibold">Password changed</p>
        <p className="text-sm text-slate-600">You can now log in with your new password.</p>
        <Link href="/login" className="btn-primary w-full">Log in</Link>
      </div>
    );

  if (state?.values?.step === "code")
    return (
      <form key={key} action={reset} className="animate-rise space-y-4">
        <input type="hidden" name="mobile" value={v("mobile")} />
        <input type="hidden" name="mobile_country" value={v("mobile_country")} />
        {sent?.ok && !done && <FormMessage state={{ ok: sent.ok }} />}
        <div>
          <label className="label" htmlFor="code">6-digit code from the email</label>
          <input id="code" name="code" required inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}"
            className="input text-center font-mono text-2xl tracking-[0.5em]" placeholder="••••••" />
        </div>
        <div>
          <label className="label" htmlFor="password">New password</label>
          <PasswordInput id="password" name="password" autoComplete="new-password" required minLength={8} />
        </div>
        <div>
          <label className="label" htmlFor="confirm">Type it again</label>
          <PasswordInput id="confirm" name="confirm" autoComplete="new-password" required minLength={8} />
        </div>
        {done?.error && <FormMessage state={{ error: done.error }} />}
        <button disabled={resetting} className="btn-primary w-full">{resetting ? "Saving…" : "Set new password"}</button>
        <a href="/forgot" className="block text-center text-sm font-semibold text-brand-700">Didn&apos;t get a code? Start again</a>
      </form>
    );

  return (
    <form key={key} action={askCode} className="space-y-4">
      <p className="text-sm text-slate-600">
        Type your mobile number. If you added a recovery email in your account, we&apos;ll send a 6-digit code to it.
      </p>
      <PhoneInput id="mobile" name="mobile" label="Mobile number" required autoComplete="tel-national"
        defaultCountry={v("mobile_country")} defaultValue={v("mobile")} />
      <FormMessage state={sent?.ok ? undefined : sent} />
      <button disabled={asking} className="btn-primary w-full"><Mail className="size-5" /> {asking ? "Sending…" : "Send code"}</button>
      <p className="text-center text-sm text-slate-600">
        No recovery email? Ask the committee admin to reset your password.
      </p>
      <p className="text-center text-sm"><Link href="/login" className="font-semibold text-brand-700">Back to log in</Link></p>
    </form>
  );
}
