"use client";

import { useActionState, useState } from "react";
import { ImageOff } from "lucide-react";
import { FormMessage } from "./FormMessage";
import type { FormState } from "@/lib/types";

/** "Remove photo" with an "Are you sure?" step (admins only; never shown for the person who registered) */
export function RemovePhotoButton({ action, memberId }: { action: (s: FormState, fd: FormData) => Promise<FormState>; memberId: string }) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const [sure, setSure] = useState(false);
  return (
    <form action={formAction} className="mt-2 space-y-2">
      <input type="hidden" name="member_id" value={memberId} />
      {!sure ? (
        <button type="button" onClick={() => setSure(true)} className="btn-secondary btn-sm text-red-700">
          <ImageOff className="size-4" /> Remove photo
        </button>
      ) : (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-red-50 p-2.5 text-sm">
          <span className="font-medium text-red-800">Remove this photo?</span>
          <button type="submit" disabled={pending} className="btn-danger btn-sm">{pending ? "Removing…" : "Yes, remove"}</button>
          <button type="button" onClick={() => setSure(false)} disabled={pending} className="btn-secondary btn-sm">Cancel</button>
        </div>
      )}
      <FormMessage state={state} />
    </form>
  );
}
