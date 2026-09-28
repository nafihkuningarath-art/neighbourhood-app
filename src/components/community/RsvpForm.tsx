"use client";

import { useActionState, useState } from "react";
import { rsvpEvent } from "@/app/actions/community";
import { FormMessage } from "../FormMessage";

/** "Is your family coming?" Yes (how many) / No */
export function RsvpForm({ eventId, going, people }: { eventId: string; going: boolean | null; people: number }) {
  const [state, action, pending] = useActionState(rsvpEvent, undefined);
  const [choice, setChoice] = useState<"yes" | "no" | "">(going === null ? "" : going ? "yes" : "no");
  return (
    <form action={action} className="mt-3 space-y-2 rounded-xl bg-slate-50 p-3">
      <input type="hidden" name="event_id" value={eventId} />
      <input type="hidden" name="going" value={choice} />
      <p className="text-sm font-medium">Is your family coming?</p>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setChoice("yes")}
          className={`btn-sm btn ${choice === "yes" ? "bg-brand-700 text-white" : "border border-slate-200 bg-surface"}`}>Yes</button>
        <button type="button" onClick={() => setChoice("no")}
          className={`btn-sm btn ${choice === "no" ? "bg-slate-700 text-white" : "border border-slate-200 bg-surface"}`}>No</button>
        {choice === "yes" && (
          <label className="flex items-center gap-2 text-sm">
            How many?
            <select name="people" defaultValue={String(people || 1)} className="input w-20 py-2">
              {Array.from({ length: 20 }, (_, i) => i + 1).map((n) => <option key={n}>{n}</option>)}
            </select>
          </label>
        )}
        {choice && <button disabled={pending} className="btn-primary btn-sm">{pending ? "Saving…" : "Save"}</button>}
      </div>
      <FormMessage state={state} />
    </form>
  );
}
