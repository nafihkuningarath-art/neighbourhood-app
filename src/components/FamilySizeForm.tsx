"use client";

import { useActionState } from "react";
import { saveFamilySize } from "@/app/actions/family";
import { FormMessage } from "./FormMessage";

/** "How many people live in your family?" — small form to change the number */
export function FamilySizeForm({ size }: { size: number | null }) {
  const [state, action, pending] = useActionState(saveFamilySize, undefined);
  return (
    <form action={action} className="space-y-2">
      <label className="label" htmlFor="family_size_edit">How many people live in your family?</label>
      <div className="flex gap-2">
        <input id="family_size_edit" name="family_size" type="number" inputMode="numeric" required min={1} max={20} step={1}
          defaultValue={size ?? ""} className="input w-24" placeholder="e.g. 5" />
        <button disabled={pending} className="btn-secondary">{pending ? "Saving…" : "Save"}</button>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
