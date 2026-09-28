"use client";

import { useActionState } from "react";
import { ShieldCheck, ShieldOff } from "lucide-react";
import { setRole } from "@/app/actions/admin";
import { FormMessage } from "./FormMessage";
import { PasswordInput } from "./PasswordInput";

/** Make admin / remove admin rights: needs the separate admin password */
export function RoleChangeForm({ userId, makeAdmin, name }: { userId: string; makeAdmin: boolean; name: string }) {
  const [state, action, pending] = useActionState(setRole, undefined);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="user_id" value={userId} />
      <input type="hidden" name="role" value={makeAdmin ? "admin" : "resident"} />
      <p className="text-sm text-slate-600">
        {makeAdmin
          ? `${name} will be able to see and change every family's details.`
          : `${name} will become a normal resident again.`}{" "}
        Type the admin password to confirm.
      </p>
      <label className="label" htmlFor={`admin_code_${userId}`}>Admin password</label>
      <PasswordInput id={`admin_code_${userId}`} name="admin_code" autoComplete="off" required />
      <FormMessage state={state} />
      <button disabled={pending} className={makeAdmin ? "btn-primary btn-sm" : "btn-secondary btn-sm"}>
        {makeAdmin ? <ShieldCheck className="size-4" /> : <ShieldOff className="size-4" />}
        {pending ? "Please wait…" : makeAdmin ? "Make admin" : "Remove admin rights"}
      </button>
    </form>
  );
}
