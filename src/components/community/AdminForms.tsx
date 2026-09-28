"use client";

import { useActionState } from "react";
import { Bell, Send } from "lucide-react";
import { postAnnouncement, saveContact, saveEvent, updateComplaint } from "@/app/actions/community";
import { COMPLAINT_STATUSES, CONTACT_CATEGORIES, STATUS_LABEL, type ComplaintStatus, type FormState } from "@/lib/types";
import { DateParts, TimeSelect } from "../DateParts";
import { FormMessage } from "../FormMessage";
import { useFieldValues } from "../useFieldValues";

/** Checkbox that keeps its tick after an error (ticked by default) */
function Tick({ state, name, label, v, defaultOn = false }: {
  state: FormState; name: string; label: React.ReactNode; v: (n: string) => string; defaultOn?: boolean;
}) {
  const checked = state?.values ? v(name) === "on" : defaultOn;
  return (
    <label className="flex items-center gap-2 text-sm font-medium">
      <input type="checkbox" name={name} defaultChecked={checked} className="size-5 accent-brand-700" /> {label}
    </label>
  );
}

const notifyLabel = <span className="flex items-center gap-1"><Bell className="size-4 text-accent-600" /> Send app notification to all families</span>;

export function AnnouncementForm() {
  const [state, action, pending] = useActionState(postAnnouncement, undefined);
  const { key, v } = useFieldValues(state);
  return (
    <form key={key} action={action} className="space-y-4">
      <div>
        <label className="label" htmlFor="title">Title</label>
        <input id="title" name="title" required minLength={3} maxLength={120} className="input" defaultValue={v("title")}
          placeholder="e.g. Water supply stopped on Sunday" />
      </div>
      <div>
        <label className="label" htmlFor="body">Message</label>
        <textarea id="body" name="body" required rows={5} maxLength={2000} className="input" defaultValue={v("body")} />
      </div>
      <Tick state={state} v={v} name="is_pinned" label="Pin to the top" />
      <Tick state={state} v={v} name="notify" label={notifyLabel} defaultOn />
      <FormMessage state={state} />
      <button disabled={pending} className="btn-primary w-full"><Send className="size-5" /> {pending ? "Posting…" : "Post announcement"}</button>
    </form>
  );
}

export function EventForm() {
  const [state, action, pending] = useActionState(saveEvent, undefined);
  const { key, v } = useFieldValues(state);
  const y = new Date().getFullYear();
  return (
    <form key={key} action={action} className="space-y-4">
      <div>
        <label className="label" htmlFor="title">Event name</label>
        <input id="title" name="title" required minLength={3} maxLength={120} className="input" defaultValue={v("title")}
          placeholder="e.g. Free medical camp" />
      </div>
      <DateParts prefix="ev" label="Date" years={[String(y), String(y + 1), String(y + 2)]} required
        day={v("ev_day")} month={v("ev_month")} year={v("ev_year")} />
      <TimeSelect name="ev_time" label="Time" value={v("ev_time")} />
      <div>
        <label className="label" htmlFor="location">Place (optional)</label>
        <input id="location" name="location" maxLength={150} className="input" defaultValue={v("location")}
          placeholder="e.g. Committee hall, Pazhanjana" />
      </div>
      <div>
        <label className="label" htmlFor="description">Details (optional)</label>
        <textarea id="description" name="description" rows={4} maxLength={2000} className="input" defaultValue={v("description")} />
      </div>
      <Tick state={state} v={v} name="notify" label={notifyLabel} defaultOn />
      <FormMessage state={state} />
      <button disabled={pending} className="btn-primary w-full">{pending ? "Saving…" : "Add event"}</button>
    </form>
  );
}

export function ContactForm() {
  const [state, action, pending] = useActionState(saveContact, undefined);
  const { key, v } = useFieldValues(state);
  return (
    <form key={key} action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="name">Name</label>
          <input id="name" name="name" required minLength={2} maxLength={80} className="input" defaultValue={v("name")}
            placeholder="e.g. Govt. Hospital Mananthavady" />
        </div>
        <div>
          <label className="label" htmlFor="category">Type</label>
          <select id="category" name="category" required className="input" defaultValue={v("category")}>
            <option value="" disabled>Choose…</option>
            {CONTACT_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="phone">Phone number</label>
          <input id="phone" name="phone" required inputMode="tel" maxLength={20} className="input" defaultValue={v("phone")}
            placeholder="e.g. 108 or +91 94470 12345" />
        </div>
        <div>
          <label className="label" htmlFor="sort_order">Order in list (optional)</label>
          <input id="sort_order" name="sort_order" type="number" min={0} max={999} className="input" defaultValue={v("sort_order", "0")} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="notes">Note (optional)</label>
        <input id="notes" name="notes" maxLength={150} className="input" defaultValue={v("notes")} placeholder="e.g. Open 24 hours" />
      </div>
      <FormMessage state={state} />
      <button disabled={pending} className="btn-primary w-full">{pending ? "Saving…" : "Add contact"}</button>
    </form>
  );
}

export function ComplaintAdminForm({ id, status, note }: { id: string; status: ComplaintStatus; note: string | null }) {
  const [state, action, pending] = useActionState(updateComplaint, undefined);
  const { key, v } = useFieldValues(state);
  return (
    <form key={key} action={action} className="mt-3 space-y-3 border-t border-slate-100 pt-3">
      <input type="hidden" name="id" value={id} />
      <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
        <select name="status" aria-label="Status" className="input" defaultValue={v("status", status)}>
          {COMPLAINT_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
        <input name="admin_note" maxLength={500} className="input" defaultValue={v("admin_note", note)}
          placeholder="Reply to the family (optional)" aria-label="Reply to the family" />
      </div>
      <FormMessage state={state} />
      <button disabled={pending} className="btn-primary btn-sm">{pending ? "Saving…" : "Save & notify family"}</button>
    </form>
  );
}
