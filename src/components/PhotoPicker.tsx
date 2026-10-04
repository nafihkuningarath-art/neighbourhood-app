"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Check, ImagePlus, Loader2, RotateCcw } from "lucide-react";

/**
 * Take or choose a photo. Before it is used, the phone:
 *  - checks it is not blurry or too dark (asks to retake if it is)
 *  - makes it smaller (JPEG, 800px faces / 1280px IDs) so it uploads fast on mobile data
 * The checked photo goes into a hidden file field (name), sent with the form.
 */
// Face photos 800px (~80 KB), ID photos 1280px so the text stays readable (~200 KB).
// 2,000 people ≈ 450 MB — fits the free 1 GB storage with room for problem videos.
const MAX_SIDE = { face: 800, id: 1280 } as const;
const BLUR_LIMIT = 25; // sharpness score below this = blurry (tested: sharp photos 150-900, blurry < 25)
const DARK_LIMIT = 45;

async function decode(file: File): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return await createImageBitmap(file);
  }
}

/** Sharpness (variance of the Laplacian) and brightness, measured at 512px */
function quality(bmp: ImageBitmap) {
  const s = 512 / Math.max(bmp.width, bmp.height);
  const w = Math.max(8, Math.round(bmp.width * Math.min(1, s)));
  const h = Math.max(8, Math.round(bmp.height * Math.min(1, s)));
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0, w, h);
  const px = ctx.getImageData(0, 0, w, h).data;
  const g = new Float32Array(w * h);
  let sum = 0;
  for (let i = 0; i < w * h; i++) {
    g[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
    sum += g[i];
  }
  let n = 0, mean = 0, m2 = 0;
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const v = g[i - w] + g[i + w] + g[i - 1] + g[i + 1] - 4 * g[i];
      n++;
      const d = v - mean;
      mean += d / n;
      m2 += d * (v - mean);
    }
  return { sharp: n ? m2 / n : 0, bright: sum / (w * h) };
}

async function toJpeg(bmp: ImageBitmap, maxSide: number): Promise<Blob | null> {
  const s = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((r) => c.toBlob(r, "image/jpeg", 0.82));
}

type Props = {
  name: "photo_file" | "id_file";
  label: string;
  hint?: string;
  kind: "face" | "id";
  savedUrl?: string | null;   // photo already saved (shown until replaced)
  saved?: boolean;            // a file is saved, even if we can't show it (ID photos for residents)
  required?: boolean;
};

export function PhotoPicker({ name, label, hint, kind, savedUrl, saved, required }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const needRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const has = !!preview || !!savedUrl || !!saved;

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  // The form can't be sent while a required photo is missing (message shown by the phone)
  useEffect(() => {
    needRef.current?.setCustomValidity(required && !has ? (kind === "face" ? "Please add a clear photo." : "Please add a photo of the ID.") : "");
  }, [required, has, kind]);

  async function pick(list: FileList | null) {
    const file = list?.[0];
    if (!file) return;
    setError(""); setBusy(true);
    try {
      if (!file.type.startsWith("image/")) throw new Error("Please choose a photo.");
      const bmp = await decode(file);
      if (Math.min(bmp.width, bmp.height) < 300) throw new Error("This photo is too small. Please take a new one.");
      const q = quality(bmp);
      if (q.bright < DARK_LIMIT) throw new Error("This photo is too dark. Please take it in better light.");
      if (q.sharp < BLUR_LIMIT) throw new Error("This photo is blurry. Hold the phone still, tap to focus and take it again.");
      const blob = await toJpeg(bmp, MAX_SIDE[kind]);
      if (!blob) throw new Error("Could not use this photo. Please try another.");
      const dt = new DataTransfer();
      dt.items.add(new File([blob], `${kind}.jpg`, { type: "image/jpeg" }));
      if (fileRef.current) fileRef.current.files = dt.files;
      setPreview(URL.createObjectURL(blob));
    } catch (e) {
      if (fileRef.current) fileRef.current.value = "";
      setPreview(null);
      setError(e instanceof Error ? e.message : "Could not use this photo.");
    } finally {
      setBusy(false);
    }
  }

  const shown = preview ?? savedUrl ?? null;
  const round = kind === "face";
  return (
    <div className="relative">
      <p className="label">{label}</p>
      <div className="flex items-center gap-4">
        <div className={`flex shrink-0 items-center justify-center overflow-hidden bg-slate-100 ring-1 ring-slate-200 ${round ? "size-24 rounded-full" : "h-20 w-32 rounded-2xl"}`}>
          {busy ? <Loader2 className="size-6 animate-spin text-slate-400" />
            : shown ? <img src={shown} alt="" className="size-full object-cover" /> // eslint-disable-line @next/next/no-img-element
            : saved ? <Check className="size-7 text-emerald-600" />
            : <Camera className="size-7 text-slate-400" />}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <label className="btn-secondary btn-sm cursor-pointer">
            <Camera className="size-4" /> {kind === "face" ? (has ? "Retake selfie" : "Take selfie") : (has ? "Retake photo" : "Take photo of ID")}
            <input type="file" accept="image/*" capture={kind === "face" ? "user" : "environment"} className="sr-only"
              onChange={(e) => { pick(e.target.files); e.target.value = ""; }} />
          </label>
          <label className="btn-secondary btn-sm cursor-pointer">
            {has ? <RotateCcw className="size-4" /> : <ImagePlus className="size-4" />} Choose from gallery
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => { pick(e.target.files); e.target.value = ""; }} />
          </label>
        </div>
      </div>
      {/* the checked, smaller photo is sent from here */}
      <input ref={fileRef} type="file" name={name} hidden tabIndex={-1} />
      {/* lets the form know a photo is still needed */}
      <input ref={needRef} type="text" aria-hidden tabIndex={-1} className="pointer-events-none absolute size-px opacity-0" value={has ? "ok" : ""} onChange={() => {}} />
      {error ? <p className="mt-2 text-sm font-medium text-heart-700" role="alert">{error}</p>
        : hint && <p className="mt-2 text-xs text-slate-500">{hint}</p>}
      {preview && !error && <p className="mt-1 flex items-center gap-1 text-xs font-medium text-emerald-700"><Check className="size-3.5" /> Clear photo — ready</p>}
    </div>
  );
}
