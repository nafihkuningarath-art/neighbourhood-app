"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Camera, Loader2, X } from "lucide-react";
import { findFaces, loadFaceApi } from "./face";

/**
 * Full-screen selfie camera with an oval guide.
 * The oval is RED until exactly one face sits nicely inside it, then turns GREEN
 * and the "Take photo" button switches on.
 */
type Props = { onCapture: (canvas: HTMLCanvasElement) => void; onClose: (error?: string) => void };

/** The oval: 70% of the screen width (max 330px), face-shaped (3 wide : 4 tall), centre at 42% of the height */
function ovalFor(cw: number, ch: number) {
  const w = Math.min(cw * 0.7, 330, ch * 0.5);
  return { cx: cw / 2, cy: ch * 0.42, rw: w / 2, rh: (w * 4) / 3 / 2 };
}

export function FaceCamera({ onCapture, onClose }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const greenSince = useRef<number | null>(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);
  const [status, setStatus] = useState<"loading" | "ready">("loading");
  const [hint, setHint] = useState("Starting camera…");
  const [good, setGood] = useState(false);
  const [steady, setSteady] = useState(false);

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("This phone's browser can't open the camera here. Please use 'Choose from gallery'.");
        const [stream] = await Promise.all([
          navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 720 }, height: { ideal: 960 } }, audio: false }),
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
      if (v && v.videoWidth) {
        try {
          const faces = await findFaces(v, 224, 0.5);
          judge(faces.map((f) => f.box), v.videoWidth, v.videoHeight, v.clientWidth, v.clientHeight);
        } catch { /* keep trying */ }
      }
      timer = setTimeout(loop, 120);
    }

    /** Is the face inside the oval, the right size, and alone? (video is shown with object-cover) */
    function judge(boxes: { x: number; y: number; width: number; height: number }[], vw: number, vh: number, cw: number, ch: number) {
      const scale = Math.max(cw / vw, ch / vh);
      const offX = (vw * scale - cw) / 2, offY = (vh * scale - ch) / 2;
      const oval = ovalFor(cw, ch);
      let msg = "", ok = false;
      if (boxes.length === 0) msg = "Show your face inside the oval";
      else if (boxes.length > 1) msg = "Only one person, please";
      else {
        const b = boxes[0];
        const fx = b.x * scale - offX, fy = b.y * scale - offY, fw = b.width * scale, fh = b.height * scale;
        const fcx = cw - (fx + fw / 2); // the preview is mirrored
        const fcy = fy + fh / 2;
        const dx = (fcx - oval.cx) / oval.rw, dy = (fcy - oval.cy) / oval.rh;
        const size = fh / (oval.rh * 2); // the face box (eyebrows to chin) vs the oval's height
        if (size < 0.45) msg = "Move the phone closer";
        else if (size > 0.9) msg = "Move the phone back a little";
        else if (Math.abs(dx) > 0.22) msg = dx > 0 ? "Move your face to the left" : "Move your face to the right";
        else if (Math.abs(dy) > 0.22) msg = dy > 0 ? "Move your face up a little" : "Move your face down a little";
        else { ok = true; msg = "Perfect — hold still"; }
      }
      const now = Date.now();
      if (ok) greenSince.current ??= now; else greenSince.current = null;
      setGood(ok);
      setSteady(ok && now - (greenSince.current ?? now) > 500);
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
    if (!v || !steady) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0); // saved the right way round (not mirrored)
    streamRef.current?.getTracks().forEach((t) => t.stop());
    onCapture(c);
  }

  const color = good ? "#22c55e" : "#ef4444";
  const [box, setBox] = useState({ w: 0, h: 0 });
  const areaRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const o = ovalFor(box.w, box.h);
  // Opened straight on <body>, so page animations can't trap it inside the page
  return createPortal(
    <div className="fixed inset-0 z-[100] flex flex-col bg-black" role="dialog" aria-modal="true" aria-label="Take a selfie">
      <div ref={areaRef} className="relative flex-1 overflow-hidden">
        <video ref={videoRef} playsInline muted className="absolute inset-0 size-full -scale-x-100 object-cover" />
        {/* the oval: dark all around it (a huge shadow), red or green outline */}
        {box.w > 0 && (
          <div aria-hidden className="pointer-events-none absolute rounded-[50%] transition-[border-color] duration-200"
            style={{
              left: o.cx - o.rw, top: o.cy - o.rh, width: o.rw * 2, height: o.rh * 2,
              border: `5px solid ${color}`, boxShadow: "0 0 0 9999px rgba(0,0,0,0.6)",
            }} />
        )}
        <button type="button" onClick={() => onClose()} aria-label="Close camera"
          className="absolute top-4 right-4 flex size-11 items-center justify-center rounded-full bg-black/50 text-white">
          <X className="size-6" />
        </button>
        <p className={`absolute inset-x-6 bottom-6 rounded-2xl px-4 py-3 text-center text-base font-semibold text-white transition-colors ${good ? "bg-emerald-600/90" : "bg-red-600/85"}`}
          role="status" aria-live="polite">
          {status === "loading" ? <span className="inline-flex items-center gap-2"><Loader2 className="size-5 animate-spin" /> {hint}</span> : hint}
        </p>
      </div>
      <div className="flex items-center justify-center bg-black p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <button type="button" onClick={take} disabled={!steady}
          className={`flex size-20 items-center justify-center rounded-full border-4 transition ${steady ? "border-emerald-400 bg-white" : "border-white/30 bg-white/20"}`}
          aria-label="Take photo">
          <Camera className={`size-8 ${steady ? "text-emerald-700" : "text-white/50"}`} />
        </button>
      </div>
    </div>,
    document.body,
  );
}
