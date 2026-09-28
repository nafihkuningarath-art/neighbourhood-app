"use client";

import { useActionState } from "react";
import { FormMessage } from "./FormMessage";
import type { FormState } from "@/lib/types";

type Props = {
  action: (s: FormState, fd: FormData) => Promise<FormState>;
  fields: Record<string, string>;
  label: string;
  pendingLabel?: string;
  className?: string;
  icon?: React.ReactNode;
};

/** A single button that runs a server action and shows the result under it */
export function ActionButton({ action, fields, label, pendingLabel, className = "btn-secondary btn-sm", icon }: Props) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} className="space-y-2">
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <button type="submit" disabled={pending} className={className}>
        {icon}
        {pending ? pendingLabel ?? "Please wait…" : label}
      </button>
      <FormMessage state={state} />
    </form>
  );
}

/** Dangerous action: the person must type DELETE first */
export function ConfirmDelete({ action, fields, what }: { action: Props["action"]; fields: Record<string, string>; what: string }) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} className="space-y-3">
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <p className="text-sm text-slate-600">
        This will permanently delete {what}. This cannot be undone. Type <b>DELETE</b> to confirm.
      </p>
      <input name="confirm" className="input" placeholder="DELETE" autoComplete="off" required />
      <button type="submit" disabled={pending} className="btn-danger w-full">
        {pending ? "Deleting…" : `Delete ${what}`}
      </button>
      <FormMessage state={state} />
    </form>
  );
}
