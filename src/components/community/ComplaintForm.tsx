"use client";

import { useActionState, useEffect, useState } from "react";
import { FileText, Film, Loader2, Paperclip, X } from "lucide-react";
import { createComplaint, prepareComplaintUpload } from "@/app/actions/community";
import { COMPLAINT_CATEGORIES, type FormState } from "@/lib/types";
import { fail } from "@/lib/validate";
import { fileType, putSigned, shrinkPhoto } from "../upload-helpers";
import { FormMessage } from "../FormMessage";
import { useFieldValues } from "../useFieldValues";

const MAX_FILES = 3;
const MAX_MB = 25;
const OK = ["image/jpeg", "image/png", "image/webp", "application/pdf", "video/mp4", "video/quicktime", "video/webm"];

type Picked = { key: string; file: File; preview?: string };

export function ComplaintForm() {
  const [picked, setPicked] = useState<Picked[]>([]);
  const [step, setStep] = useState("");
  const [state, action, pending] = useActionState(async (prev: FormState, fd: FormData): Promise<FormState> => {
    if (picked.length) {
      setStep("Getting files ready…");
      const ready = await Promise.all(picked.map((p) => shrinkPhoto(p.file)));
      for (const f of ready) {
        if (!OK.includes(fileType(f))) { setStep(""); return fail(fd, `"${f.name}" can't be added. Use a photo, a video (MP4/MOV) or a PDF.`); }
        if (f.size > MAX_MB * 1024 * 1024) { setStep(""); return fail(fd, `"${f.name}" is bigger than ${MAX_MB} MB. Please record a shorter video (30 seconds or less).`); }
      }
      const slots = await prepareComplaintUpload(ready.map((f) => ({ type: fileType(f), size: f.size })));
      if ("error" in slots) { setStep(""); return fail(fd, slots.error); }
      const files = [];
      for (let i = 0; i < ready.length; i++) {
        setStep(`Uploading ${i + 1} of ${ready.length}…`);
        if (!(await putSigned(slots.slots[i].url, ready[i]))) { setStep(""); return fail(fd, "Upload failed. Please check your internet and try again."); }
        files.push({ path: slots.slots[i].path, type: fileType(ready[i]), name: ready[i].name });
      }
      fd.set("folder", slots.folder);
      fd.set("files", JSON.stringify(files));
    }
    setStep("Sending…");
    const res = await createComplaint(prev, fd);
    setStep("");
    return res;
  }, undefined);
  const { key, v } = useFieldValues(state);

  useEffect(() => () => picked.forEach((p) => p.preview && URL.revokeObjectURL(p.preview)), [picked]);

  function add(list: FileList | null) {
    if (!list) return;
    const room = MAX_FILES - picked.length;
    const next = [...list].slice(0, Math.max(0, room)).map((file) => ({
      key: `${file.name}-${file.size}-${Math.random()}`,
      file,
      preview: file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined,
    }));
    setPicked((p) => [...p, ...next]);
  }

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
          defaultValue={v("title")} placeholder="e.g. Water pipe broken near our house" />
      </div>
      <div>
        <label className="label" htmlFor="description">More details (optional)</label>
        <textarea id="description" name="description" rows={4} maxLength={1000} className="input"
          defaultValue={v("description")} placeholder="Where exactly, since when…" />
      </div>

      <div>
        <p className="label">Photos, video or file (optional)</p>
        {picked.length > 0 && (
          <ul className="mb-2 grid grid-cols-3 gap-2">
            {picked.map((p) => (
              <li key={p.key} className="relative animate-pop">
                {p.preview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.preview} alt={p.file.name} className="aspect-square w-full rounded-2xl object-cover" />
                ) : (
                  <span className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-2xl bg-slate-100 p-1 text-center text-[10px] text-slate-600">
                    {fileType(p.file).startsWith("video/") ? <Film className="size-6 text-brand-700" /> : <FileText className="size-6 text-heart-600" />}
                    <span className="line-clamp-2 break-all">{p.file.name}</span>
                    <span>{(p.file.size / 1024 / 1024).toFixed(1)} MB</span>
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
        {picked.length < MAX_FILES && (
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-surface px-4 py-4 text-sm font-semibold text-slate-600 transition hover:border-brand-600 hover:text-brand-800">
            <Paperclip className="size-5" /> Add photo, video or PDF
            <input type="file" multiple accept="image/*,video/mp4,video/quicktime,video/webm,video/*,application/pdf" className="sr-only"
              onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
          </label>
        )}
        <p className="mt-1 text-xs text-slate-500">Up to {MAX_FILES} files. Videos: {MAX_MB} MB max (about 30 seconds). Only you and the committee can see them.</p>
      </div>

      <FormMessage state={state} />
      <button disabled={pending} className="btn-primary w-full">
        {pending && <Loader2 className="size-5 animate-spin" />} {pending ? step || "Sending…" : "Send to committee"}
      </button>
    </form>
  );
}
