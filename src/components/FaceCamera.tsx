"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Camera, Loader2, Minus, Plus, X } from "lucide-react";
import { findFaces, loadFaceApi } from "./face";

/**
 * Full-screen selfie camera.
 * - The whole camera view is shown (nothing is cut off), inside a rounded 3:4 frame.
 * - A big face-shaped guide. It turns GREEN when the face sits nicely inside it.
 * - Zoom - / + buttons and a slider, so the person can fit their own face without help.
 * - The photo button works as soon as ONE face is found at a usable size and place.
 *   (Every photo is checked again afterwards: one face, not blurry, not dark.)
 */
type Props = { onCapture: (canvas: HTMLCanvasElement) => void; onClose: (error?: string) => void };

const MIN_ZOOM = 0.5; // below 1x the picture is shown smaller, so a big/close face still fits the guide
const MAX_ZOOM = 2; // more than this makes the photo too small to check
const STEP = 0.25;

/** The guide: 80% of the frame width, face-shaped (3 wide : 4 tall), in the middle */
function ovalFor(cw: number, ch: number) {
  let rw = (cw * 0.8) / 2;
  let rh = (rw * 4) / 3;
  if (rh > ch * 0.48) { rh = ch * 0.48; rw = (rh * 3) / 4; }
  return { cx: cw / 2, cy: ch * 0.5, rw, rh };
}

export function FaceCamera({ onCapture, onClose }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const greenSince = useRef<number | null>(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);
  const [status, setStatus] = useState<"loading" | "ready">("loading");
  const [hint, setHint] = useState("Starting camera…");
  const [good, setGood] = useState(false);   // face is nicely inside the guide (green)
  const [canTake, setCanTake] = useState(false); // one usable face is found (photo button on)
  const [zoom, setZoom] = useState(1);

  // measured space for the frame
  const areaRef = useRef<HTMLDivElement>(null);
  const [area, setArea] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setArea({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // frame: 3:4 portrait, as big as fits
  const availW = Math.max(0, area.w - 24), availH = Math.max(0, area.h - 8);
  const fh = Math.min(availH, (availW * 4) / 3);
  const fw = (fh * 3) / 4;
  const oval = ovalFor(fw, fh);

  // the camera loop reads these (so it never works with old values)
  const dimsRef = useRef({ fw: 0, fh: 0 });
  const zoomRef = useRef(1);
  useEffect(() => { dimsRef.current = { fw, fh }; zoomRef.current = zoom; });

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("This phone's browser can't open the camera here. Please use 'Choose from gallery'.");
        const [stream] = await Promise.all([
          navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1080 }, height: { ideal: 1440 } }, audio: false }),
          loadFaceApi(),
        ]);
        if (stop) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        const v = videoRef.current!;
        v.srcObject = stream;
        await v.play();
        setStatus("ready");
        loop();
      } catch (e) {
        const msg = e instanceof Error && e.name === "NotAllowedError"
          ? "Camera permission was blocked. Allow the camera for this site in your phone's settings, or use 'Choose from gallery'."
          : e instanceof Error ? e.message : "Could not open the camera.";
        closeRef.current(msg);
      }
    }

    async function loop() {
      if (stop) return;
      const v = videoRef.current;
      if (v && v.videoWidth && dimsRef.current.fw > 0) {
        try {
          const faces = await findFaces(v, 224, 0.5);
          judge(faces.map((f) => f.box), v.videoWidth, v.videoHeight);
        } catch { /* keep trying */ }
      }
      timer = setTimeout(loop, 120);
    }

    /** Is there one face, a usable size, and close to the guide? (the video fills the frame, mirrored, then zoomed from the middle) */
    function judge(boxes: { x: number; y: number; width: number; height: number }[], vw: number, vh: number) {
      const { fw: cw, fh: ch } = dimsRef.current;
      const z = zoomRef.current;
      const scale = Math.max(cw / vw, ch / vh);
      const offX = (vw * scale - cw) / 2, offY = (vh * scale - ch) / 2;
      const o = ovalFor(cw, ch);
      let msg = "", ok = false, take = false;
      if (boxes.length === 0) msg = "Show your face in the oval";
      else if (boxes.length > 1) msg = "Only one person, please";
      else {
        const b = boxes[0];
        const cxRaw = (b.x + b.width / 2) * scale - offX;
        const cyRaw = (b.y + b.height / 2) * scale - offY;
        const fcx = cw - ((cxRaw - cw / 2) * z + cw / 2); // the preview is mirrored
        const fcy = (cyRaw - ch / 2) * z + ch / 2;
        const size = (b.height * scale * z) / (o.rh * 2); // the face (eyebrows to chin) vs the guide's height
        const dx = (fcx - o.cx) / o.rw, dy = (fcy - o.cy) / o.rh;
        if (size < 0.35) msg = z < MAX_ZOOM ? "A little closer — or tap + to zoom in" : "Move the phone a little closer";
        else if (size > 0.95) msg = z > MIN_ZOOM ? "Too close — tap − to zoom out" : "Move the phone back a little";
        else if (Math.abs(dx) > 0.5) msg = dx > 0 ? "Move your face to the left" : "Move your face to the right";
        else if (Math.abs(dy) > 0.5) msg = dy > 0 ? "Move your face up a little" : "Move your face down a little";
        else {
          take = true;
          if (Math.abs(dx) > 0.3) msg = dx > 0 ? "Almost — a little to the left" : "Almost — a little to the right";
          else if (Math.abs(dy) > 0.3) msg = dy > 0 ? "Almost — a little higher" : "Almost — a little lower";
          else { ok = true; msg = "Perfect — tap the button"; }
        }
      }
      const now = Date.now();
      if (ok) greenSince.current ??= now; else greenSince.current = null;
      setGood(ok);
      setCanTake(take);
      setHint(msg);
    }

    start();
    return () => {
      stop = true;
      if (timer) clearTimeout(timer);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  function take() {
    const v = videoRef.current;
    if (!v || !canTake || !v.videoWidth) return;
    const { fw: cw, fh: ch } = dimsRef.current;
    const z = zoomRef.current;
    // what is visible in the frame (after zoom; never more than the camera really sees), saved the right way round (not mirrored)
    const scale = Math.max(cw / v.videoWidth, ch / v.videoHeight);
    const sw = Math.min(v.videoWidth, cw / (scale * z)), sh = Math.min(v.videoHeight, ch / (scale * z));
    const sx = (v.videoWidth - sw) / 2, sy = (v.videoHeight - sh) / 2;
    const c = document.createElement("canvas");
    c.width = Math.round(sw); c.height = Math.round(sh);
    c.getContext("2d")!.drawImage(v, sx, sy, sw, sh, 0, 0, c.width, c.height);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    onCapture(c);
  }

  const change = (d: number) => setZoom((z) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round((z + d) * 100) / 100)));
  const ring = good ? "#34d399" : "rgba(255,255,255,0.85)";

  // Opened straight on <body>, so page animations can't trap it inside the page
  return createPortal(
    <div className="fixed inset-0 z-[100] flex flex-col bg-neutral-950 text-white" role="dialog" aria-modal="true" aria-label="Take a selfie">
      <div className="flex items-center justify-between px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2">
        <button type="button" onClick={() => onClose()} aria-label="Close camera"
          className="flex size-10 items-center justify-center rounded-full bg-white/10 active:bg-white/20">
          <X className="size-5" />
        </button>
        <p className="text-sm font-semibold tracking-wide text-white/90">Take a selfie</p>
        <span className="size-10" aria-hidden />
      </div>

      <div ref={areaRef} className="flex min-h-0 flex-1 items-center justify-center">
        {fw > 0 && (
          <div className="relative overflow-hidden rounded-[2rem] bg-black ring-1 ring-white/10" style={{ width: fw, height: fh }}>
            <video ref={videoRef} playsInline muted
              className="absolute inset-0 size-full object-cover transition-transform duration-150"
              style={{ transform: `scale(${-zoom}, ${zoom})` }} />
            {/* the guide: the rest of the picture is dimmed */}
            <div aria-hidden className="pointer-events-none absolute rounded-[50%] transition-[border-color,box-shadow] duration-300"
              style={{
                left: oval.cx - oval.rw, top: oval.cy - oval.rh, width: oval.rw * 2, height: oval.rh * 2,
                border: `3px solid ${ring}`,
                boxShadow: `0 0 0 9999px rgba(0,0,0,0.55)${good ? ", 0 0 32px rgba(52,211,153,0.55)" : ""}`,
              }} />
            {/* the message, floating at the top of the picture */}
            <p role="status" aria-live="polite"
              className="absolute inset-x-4 top-4 flex items-center justify-center gap-2 rounded-full bg-black/45 px-4 py-2.5 text-center text-sm font-semibold backdrop-blur-md">
              {status === "loading" ? <Loader2 className="size-4 animate-spin" /> : (
                <span className={`size-2.5 shrink-0 rounded-full ${good ? "bg-emerald-400" : canTake ? "bg-amber-300" : "bg-white/60"}`} />
              )}
              {hint}
            </p>
          </div>
        )}
      </div>

      <div className="space-y-4 px-6 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        {/* zoom: - slider + */}
        <div className="mx-auto flex max-w-sm items-center gap-3 rounded-full bg-white/10 px-3 py-2">
          <button type="button" onClick={() => change(-STEP)} disabled={zoom <= MIN_ZOOM} aria-label="Zoom out"
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/10 active:bg-white/25 disabled:opacity-30">
            <Minus className="size-5" />
          </button>
          <input type="range" min={MIN_ZOOM} max={MAX_ZOOM} step={0.05} value={zoom} aria-label="Zoom"
            onChange={(e) => setZoom(Number(e.target.value))} className="h-1.5 min-w-0 flex-1 accent-white" />
          <button type="button" onClick={() => change(STEP)} disabled={zoom >= MAX_ZOOM} aria-label="Zoom in"
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/10 active:bg-white/25 disabled:opacity-30">
            <Plus className="size-5" />
          </button>
          <span className="w-10 shrink-0 text-right text-xs font-semibold tabular-nums text-white/80">{zoom.toFixed(1)}×</span>
        </div>

        {/* photo button */}
        <div className="flex justify-center">
          <button type="button" onClick={take} disabled={!canTake} aria-label="Take photo"
            className={`flex size-[4.5rem] items-center justify-center rounded-full border-4 p-1 transition ${good ? "border-emerald-400" : canTake ? "border-white" : "border-white/25"}`}>
            <span className={`flex size-full items-center justify-center rounded-full transition ${canTake ? "bg-white" : "bg-white/20"}`}>
              <Camera className={`size-7 ${canTake ? "text-neutral-900" : "text-white/40"}`} />
            </span>
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
