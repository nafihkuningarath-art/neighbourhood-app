"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, Check, ImagePlus, Loader2, RotateCcw } from "lucide-react";
import { canvasToFile, cropAroundFace, faceVector, fileToCanvas, findFaces, loadPrintModels, sharpness } from "./face";
import { FaceCamera } from "./FaceCamera";

/**
 * A person's face photo. Every photo is checked on the phone before it can be used:
 * exactly ONE real human face, big enough, not blurry/dark -> cut to a portrait (800px).
 */
const BLUR_LIMIT = 15; // tested: sharp photos 150-900; only very blurry photos fall below this
const DARK_LIMIT = 30;
const PRINT_WAIT = 4000; // slow internet: don't hold the person up longer than this for the look-alike check

type Props = {
  name: "photo_file";
  label: string;
  hint?: string;
  savedUrl?: string | null;   // photo already saved (shown until replaced)
  required?: boolean;
};

export function PhotoPicker({ name, label, hint, savedUrl, required }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const needRef = useRef<HTMLInputElement>(null);
  const vecRef = useRef<HTMLInputElement>(null);
  const printTurn = useRef(0);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [camera, setCamera] = useState(false);
  const has = !!preview || !!savedUrl;

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => {
    needRef.current?.setCustomValidity(required && !has ? "Please add a clear photo of the face." : "");
  }, [required, has]);

  const reject = useCallback((msg: string) => {
    printTurn.current++;
    if (fileRef.current) fileRef.current.value = "";
    if (vecRef.current) vecRef.current.value = "";
    setPreview(null);
    setError(msg);
  }, []);

  /** Checks a picture and, if it's good, puts it in the form */
  const checkAndUse = useCallback(async (src: HTMLCanvasElement, fromCamera = false) => {
    setError("");
    try {
      if (Math.min(src.width, src.height) < 240) return reject("This photo is too small. Please take a new one or choose a bigger photo.");
      setBusy("Checking the photo…");
      const faces = await findFaces(src, 416, 0.5);
      if (faces.length === 0) return reject("No face found. Please use a photo that shows the person's face clearly.");
      if (faces.length > 1) return reject("More than one face. Please use a photo of only this person.");
      const box = faces[0].box;
      // Only a tiny face (a far-away photo) is refused. The camera already checks the size with the oval.
      if (!fromCamera && box.width < src.width * 0.12)
        return reject("The face is too small in this photo. Please choose a closer photo, or take a selfie.");
      const out = cropAroundFace(src, box, 800);
      const q = sharpness(out);
      if (q.bright < DARK_LIMIT) return reject("This photo is too dark. Please use a brighter one.");
      if (q.sharp < BLUR_LIMIT) return reject("This photo is blurry. Please take it again, holding the phone still.");
      const file = await canvasToFile(out, "face.jpg", 0.85);
      if (!file) return reject("Could not use this photo. Please try another.");
      if (vecRef.current) {
        setBusy("Almost done…");
        vecRef.current.value = "";
        const turn = ++printTurn.current;
        // the print is filled in when it is ready, even after we stop waiting (but never for an older photo)
        const ready = faceVector(out).then((v) => {
          if (v && vecRef.current && turn === printTurn.current) vecRef.current.value = JSON.stringify(v.map((n) => Math.round(n * 1e5) / 1e5));
        });
        await Promise.race([ready, new Promise((r) => setTimeout(r, PRINT_WAIT))]);
      }
      const dt = new DataTransfer();
      dt.items.add(file);
      if (fileRef.current) fileRef.current.files = dt.files;
      setPreview(URL.createObjectURL(file));
    } catch {
      reject("Could not check this photo. Please check your internet and try again.");
    } finally {
      setBusy("");
    }
  }, [reject]);

  async function pickFile(list: FileList | null) {
    const file = list?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) return reject("Please choose a photo.");
    setBusy("Opening the photo…");
    loadPrintModels().catch(() => {});
    try { await checkAndUse(await fileToCanvas(file, 1600)); } catch { setBusy(""); reject("Could not open this photo. Please try another."); }
  }

  const shown = preview ?? savedUrl ?? null;
  return (
    <div className="relative">
      <p className="label">{label}</p>
      <div className="flex items-center gap-4">
        <div className={`flex shrink-0 items-center justify-center overflow-hidden bg-slate-100 ring-1 ring-slate-200 h-28 w-24 rounded-[50%]`}>
          {busy ? <Loader2 className="size-6 animate-spin text-slate-400" />
            : shown ? <img src={shown} alt="" className="size-full object-cover" /> // eslint-disable-line @next/next/no-img-element
            : <Camera className="size-7 text-slate-400" />}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <button type="button" className="btn-secondary btn-sm" disabled={!!busy} onClick={() => { setError(""); setCamera(true); loadPrintModels().catch(() => {}); }}>
            <Camera className="size-4" /> {has ? "Retake selfie" : "Take selfie"}
          </button>
          <label className="btn-secondary btn-sm cursor-pointer">
            {has ? <RotateCcw className="size-4" /> : <ImagePlus className="size-4" />} Choose from gallery
            <input type="file" accept="image/*" className="sr-only" disabled={!!busy}
              onChange={(e) => { pickFile(e.target.files); e.target.value = ""; }} />
          </label>
        </div>
      </div>
      {/* the checked photo is sent from here */}
      <input ref={fileRef} type="file" name={name} hidden tabIndex={-1} />
      <input ref={vecRef} type="hidden" name="face_vec" />
      {/* not read-only on purpose: phones skip read-only fields when checking a form */}
      <input ref={needRef} type="text" aria-hidden tabIndex={-1} className="pointer-events-none absolute size-px opacity-0" value={has ? "ok" : ""} onChange={() => {}} />
      {busy ? <p className="mt-2 text-xs text-slate-500">{busy}</p>
        : error ? <p className="mt-2 text-sm font-medium text-heart-700" role="alert">{error}</p>
        : hint && <p className="mt-2 text-xs text-slate-500">{hint}</p>}
      {preview && !error && !busy && <p className="mt-1 flex items-center gap-1 text-xs font-medium text-emerald-700"><Check className="size-3.5" /> Clear face photo — ready</p>}
      {camera && (
        <FaceCamera
          onCapture={(c) => { setCamera(false); checkAndUse(c, true); }}
          onClose={(err) => { setCamera(false); if (err) setError(err); }}
        />
      )}
    </div>
  );
}
