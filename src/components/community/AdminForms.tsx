"use client";

import { useActionState, useEffect, useState } from "react";
import { AlertTriangle, Bell, Droplet, FileText, ImagePlus, Loader2, Megaphone, Newspaper, Send, X } from "lucide-react";
import {
  closeBloodRequest, postAnnouncement, prepareUpload, saveContact, saveEvent, shareBloodRequest, updateComplaint,
} from "@/app/actions/community";
import {
  COMPLAINT_STATUSES, CONTACT_CATEGORIES, MAX_FILE_MB, MAX_POST_FILES, POST_KIND_LABEL, POST_KINDS, STATUS_LABEL,
  type ComplaintStatus, type FormState, type PostFile, type PostKind,
} from "@/lib/types";
import { fail } from "@/lib/validate";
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

const KIND_STYLE: Record<PostKind, { icon: typeof Newspaper; on: string }> = {
  news: { icon: Newspaper, on: "border-brand-700 bg-brand-700 text-white" },
  announcement: { icon: Megaphone, on: "border-brand-700 bg-brand-700 text-white" },
  urgent: { icon: AlertTriangle, on: "border-heart-600 bg-heart-600 text-white" },
  blood: { icon: Droplet, on: "border-heart-600 bg-heart-600 text-white" },
};

type Picked = { key: string; file: File; preview?: string };

/** Makes phone photos smaller (max 1600px, JPEG) so they upload fast and storage lasts */
async function shrinkPhoto(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bmp, 0, 0, w, h);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.82));
    if (!blob || blob.size >= file.size && ["image/jpeg", "image/png", "image/webp"].includes(file.type)) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}

async function uploadAll(picked: Picked[], onStep: (msg: string) => void): Promise<{ folder: string; files: PostFile[] } | { error: string }> {
  onStep("Getting photos ready…");
  const ready = await Promise.all(picked.map((p) => shrinkPhoto(p.file)));
  for (const f of ready) {
    if (!OK_TYPES.includes(f.type)) return { error: `"${f.name}" can't be added. Use a photo (JPG, PNG) or a PDF.` };
    if (f.size > MAX_FILE_MB * 1024 * 1024) return { error: `"${f.name}" is bigger than ${MAX_FILE_MB} MB.` };
  }
  const slots = await prepareUpload(ready.map((f) => ({ type: f.type, size: f.size })));
  if ("error" in slots) return slots;
  const files: PostFile[] = [];
  for (let i = 0; i < ready.length; i++) {
    onStep(`Uploading ${i + 1} of ${ready.length}…`);
    const body = new FormData();
    body.append("cacheControl", "3600");
    body.append("", ready[i]);
    const res = await fetch(slots.slots[i].url, { method: "PUT", body, headers: { "x-upsert": "false" } }).catch(() => null);
    if (!res?.ok) return { error: "Upload failed. Please check your internet and try again." };
    files.push({ path: slots.slots[i].path, type: ready[i].type, name: ready[i].name });
  }
  return { folder: slots.folder, files };
}

const OK_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

export function AnnouncementForm() {
  const [picked, setPicked] = useState<Picked[]>([]);
  const [step, setStep] = useState("");
  const [kind, setKind] = useState<PostKind>("news");
  const [state, action, pending] = useActionState(async (prev: FormState, fd: FormData): Promise<FormState> => {
    if (picked.length) {
      const up = await uploadAll(picked, setStep);
      setStep("");
      if ("error" in up) return fail(fd, up.error);
      fd.set("folder", up.folder);
      fd.set("files", JSON.stringify(up.files));
    }
    setStep("Posting…");
    const res = await postAnnouncement(prev, fd);
    setStep("");
    if (res?.ok) { setPicked([]); setKind("news"); }
    return res;
  }, undefined);
  const { key, v } = useFieldValues(state);

  useEffect(() => () => picked.forEach((p) => p.preview && URL.revokeObjectURL(p.preview)), [picked]);

  function add(list: FileList | null) {
    if (!list) return;
    const room = MAX_POST_FILES - picked.length;
    const next = [...list].slice(0, Math.max(0, room)).map((file) => ({
      key: `${file.name}-${file.size}-${Math.random()}`,
      file,
      preview: file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined,
    }));
    setPicked((p) => [...p, ...next]);
  }

  return (
    <form key={key} action={action} className="space-y-4">
      <fieldset>
        <legend className="label">Type of post</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {POST_KINDS.map((k) => {
            const { icon: Icon, on } = KIND_STYLE[k];
            const active = kind === k;
            return (
              <label key={k} className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-2xl border px-3 py-2.5 text-sm font-semibold transition ${active ? on : "border-slate-200 bg-surface text-slate-700 hover:border-brand-600"}`}>
                <input type="radio" name="kind" value={k} className="sr-only" checked={active} onChange={() => setKind(k)} />
                <Icon className="size-4" /> {POST_KIND_LABEL[k]}
              </label>
            );
          })}
        </div>
        {kind === "blood" && <p className="mt-2 text-xs text-heart-700">Blood posts show in red at the top of everyone&apos;s dashboard for 7 days.</p>}
      </fieldset>
      <div>
        <label className="label" htmlFor="title">Title</label>
        <input id="title" name="title" required minLength={3} maxLength={120} className="input" defaultValue={v("title")}
          placeholder="e.g. Panchayath has begun building new houses for the poor" />
      </div>
      <div>
        <label className="label" htmlFor="body">Message</label>
        <textarea id="body" name="body" required rows={5} maxLength={2000} className="input" defaultValue={v("body")} />
      </div>

      <div>
        <p className="label">Photos & files (optional)</p>
        {picked.length > 0 && (
          <ul className="mb-2 grid grid-cols-4 gap-2">
            {picked.map((p) => (
              <li key={p.key} className="relative animate-pop">
                {p.preview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.preview} alt={p.file.name} className="aspect-square w-full rounded-2xl object-cover" />
                ) : (
                  <span className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-2xl bg-slate-100 p-1 text-center text-[10px] text-slate-600">
                    <FileText className="size-6 text-heart-600" /> <span className="line-clamp-2 break-all">{p.file.name}</span>
                  </span>
                )}
                <button type="button" aria-label={`Remove ${p.file.name}`} disabled={pending}
                  onClick={() => setPicked((all) => all.filter((x) => x.key !== p.key))}
                  className="absolute -top-1.5 -right-1.5 flex size-6 items-center justify-center rounded-full bg-slate-900 text-white shadow">
                  <X className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {picked.length < MAX_POST_FILES && (
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-surface px-4 py-4 text-sm font-semibold text-slate-600 transition hover:border-brand-600 hover:text-brand-800">
            <ImagePlus className="size-5" /> Add photos or PDF
            <input type="file" multiple accept="image/jpeg,image/png,image/webp,image/*,application/pdf" className="sr-only"
              onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
          </label>
        )}
        <p className="mt-1 text-xs text-slate-500">Up to {MAX_POST_FILES} files, {MAX_FILE_MB} MB each. Only approved families can open them.</p>
      </div>

      <Tick state={state} v={v} name="is_pinned" label="Pin to the top" />
      <Tick state={state} v={v} name="notify" label={notifyLabel} defaultOn />
      <FormMessage state={state} />
      <button disabled={pending} className="btn-primary w-full">
        {pending ? <Loader2 className="size-5 animate-spin" /> : <Send className="size-5" />} {pending ? step || "Posting…" : "Post"}
      </button>
    </form>
  );
}

/** Admin: after calling the family, share a blood request with everyone */
export function BloodShareForm({ id, title, body }: { id: string; title: string; body: string }) {
  const [state, action, pending] = useActionState(shareBloodRequest, undefined);
  const { key, v } = useFieldValues(state);
  if (state?.ok) return <FormMessage state={state} />;
  return (
    <form key={key} action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <p className="text-xs text-slate-500">You can change the words before sharing. Everyone will see this.</p>
      <input name="title" required minLength={3} maxLength={120} className="input" defaultValue={v("title", title)} aria-label="Title" />
      <textarea name="body" required rows={4} maxLength={2000} className="input" defaultValue={v("body", body)} aria-label="Message" />
      <Tick state={state} v={v} name="notify" label={notifyLabel} defaultOn />
      <FormMessage state={state} />
      <button disabled={pending} className="btn w-full bg-heart-600 text-white hover:bg-heart-700">
        <Droplet className="size-5" /> {pending ? "Sharing…" : "Checked — share with everyone"}
      </button>
    </form>
  );
}

/** Admin: mark "not shared" or "blood arranged" */
export function BloodCloseForm({ id, to, label }: { id: string; to: "declined" | "closed"; label: string }) {
  const [state, action, pending] = useActionState(closeBloodRequest, undefined);
  const { key, v } = useFieldValues(state);
  if (state?.ok) return <FormMessage state={state} />;
  return (
    <form key={key} action={action} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="to" value={to} />
      <input name="admin_note" maxLength={500} className="input" defaultValue={v("admin_note")}
        placeholder="Message to the family (optional)" aria-label="Message to the family" />
      <FormMessage state={state} />
      <button disabled={pending} className="btn-secondary btn-sm w-full">{pending ? "Saving…" : label}</button>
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
