"use client";

import { useActionState } from "react";
import { changePassword, updateMyName } from "@/app/actions/auth";
import { FormMessage } from "./FormMessage";
import { NameFields, splitName } from "./PersonFields";
import { PasswordInput } from "./PasswordInput";

export function NameForm({ name, first, last }: { name: string; first?: string | null; last?: string | null }) {
  const [state, action, pending] = useActionState(updateMyName, undefined);
  const split = splitName(name);
  const v = (n: string, f?: string | null) => state?.values?.[n] ?? f ?? "";
  return (
    <form action={action} className="space-y-3">
      <p className="font-semibold">Your name</p>
      <NameFields v={(n) => v(n, n === "first_name" ? first ?? split.first : last ?? split.last)} />
      <FormMessage state={state} />
      <button disabled={pending} className="btn-secondary">{pending ? "Saving…" : "Save name"}</button>
    </form>
  );
}

export function ChangePasswordForm() {
  const [state, action, pending] = useActionState(changePassword, undefined);
  return (
    <form action={action} className="space-y-3">
      <div>
        <label className="label" htmlFor="current">Current password</label>
        <PasswordInput id="current" name="current" autoComplete="current-password" required />
      </div>
      <div>
        <label className="label" htmlFor="password">New password</label>
        <PasswordInput id="password" name="password" autoComplete="new-password" required minLength={8} />
      </div>
      <div>
        <label className="label" htmlFor="confirm">Type new password again</label>
        <PasswordInput id="confirm" name="confirm" autoComplete="new-password" required minLength={8} />
      </div>
      <FormMessage state={state} />
      <button disabled={pending} className="btn-secondary">{pending ? "Saving…" : "Change password"}</button>
    </form>
  );
}

