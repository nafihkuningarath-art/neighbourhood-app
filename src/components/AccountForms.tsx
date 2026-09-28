"use client";

import { useActionState } from "react";
import { changePassword, updateMyName } from "@/app/actions/auth";
import { updateInviteCode } from "@/app/actions/admin";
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

export function InviteCodeForm({ current }: { current: string }) {
  const [state, action, pending] = useActionState(updateInviteCode, undefined);
  return (
    <form action={action} className="space-y-3">
      <p className="text-sm text-slate-600">
        Current code: <span className="rounded-lg bg-slate-100 px-2 py-1 font-mono font-semibold">{current}</span>
      </p>
      <label className="label" htmlFor="invite_code">New code</label>
      <input id="invite_code" name="invite_code" required minLength={6} maxLength={50} autoComplete="off"
        className="input font-mono uppercase" placeholder="e.g. VLM-2026-RAIN" />
      <FormMessage state={state} />
      <button disabled={pending} className="btn-secondary">{pending ? "Saving…" : "Change code"}</button>
    </form>
  );
}
