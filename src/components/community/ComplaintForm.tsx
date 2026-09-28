"use client";

import { useActionState } from "react";
import { createComplaint } from "@/app/actions/community";
import { COMPLAINT_CATEGORIES } from "@/lib/types";
import { FormMessage } from "../FormMessage";
import { useFieldValues } from "../useFieldValues";

export function ComplaintForm() {
  const [state, action, pending] = useActionState(createComplaint, undefined);
  const { key, v } = useFieldValues(state);
  return (
    <form key={key} action={action} className="space-y-4">
      <div>
        <label className="label" htmlFor="category">Type of problem</label>
        <select id="category" name="category" required className="input" defaultValue={v("category")}>
          <option value="" disabled>Choose…</option>
          {COMPLAINT_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="title">What is the problem?</label>
        <input id="title" name="title" required minLength={3} maxLength={120} className="input"
          defaultValue={v("title")} placeholder="e.g. Street light not working near the masjid" />
      </div>
      <div>
        <label className="label" htmlFor="description">More details (optional)</label>
        <textarea id="description" name="description" rows={4} maxLength={1000} className="input"
          defaultValue={v("description")} placeholder="Where exactly, since when…" />
      </div>
      <FormMessage state={state} />
      <button disabled={pending} className="btn-primary w-full">{pending ? "Sending…" : "Send to committee"}</button>
    </form>
  );
}
