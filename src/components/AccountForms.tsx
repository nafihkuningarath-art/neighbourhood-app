"use client";

import { useActionState } from "react";
import { changePassword, updateMyName } from "@/app/actions/auth";
import { FormMessage } from "./FormMessage";
import { PasswordInput } from "./PasswordInput";

export function NameForm({ name }: { name: string }) {
  const [state, action, pending] = useActionState(updateMyName, undefined);
  return (
    <form action={action} className="space-y-3">
      <label className="label" htmlFor="full_name">Your name</label>
      <input id="full_name" name="full_name" defaultValue={name} required minLength={2} maxLength={100} className="input" />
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

