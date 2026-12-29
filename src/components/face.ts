/**
 * Face checks that run ON THE PHONE (nothing is sent anywhere):
 * is there exactly one real face, big enough, in the photo?
 * Uses face-api (MIT licence) from /vendor, with its small face finder model from /models (loaded once, then cached).
 */

type Box = { x: number; y: number; width: number; height: number };
type Detection = { score: number; box: Box };

type FaceApi = {
  nets: {
    tinyFaceDetector: { loadFromUri(url: string): Promise<void>; isLoaded: boolean };
    faceLandmark68TinyNet: { loadFromUri(url: string): Promise<void>; isLoaded: boolean };
    faceRecognitionNet: { loadFromUri(url: string): Promise<void>; isLoaded: boolean };
  };
  detectSingleFace(input: HTMLCanvasElement, options: unknown): {
    withFaceLandmarks(tiny: boolean): { withFaceDescriptor(): Promise<{ descriptor: Float32Array } | undefined> };
  };
  TinyFaceDetectorOptions: new (o: { inputSize: number; scoreThreshold: number }) => unknown;
  detectAllFaces(input: HTMLVideoElement | HTMLCanvasElement | HTMLImageElement, options: unknown): Promise<Detection[]>;
  tf: { setBackend(name: string): Promise<boolean>; ready(): Promise<void>; getBackend(): string };
};

/** Use the phone's graphics chip (fast); if it can't, use the normal processor (slower but works everywhere) */
async function pickEngine(f: FaceApi) {
  for (const name of ["webgl", "cpu"]) {
    try {
      if (await f.tf.setBackend(name)) { await f.tf.ready(); return; }
    } catch { /* try the next one */ }
  }
}

declare global {
  interface Window { faceapi?: FaceApi }
}

let api: Promise<FaceApi> | null = null;

/** Loads the library + the small face finder (~1.5 MB, once) */
export function loadFaceApi(): Promise<FaceApi> {
  api ??= new Promise<FaceApi>((resolve, reject) => {
    const done = async () => {
      const f = window.faceapi;
      if (!f) return reject(new Error("face library missing"));
      await pickEngine(f);
      await f.nets.tinyFaceDetector.loadFromUri("/models");
      resolve(f);
    };
    if (window.faceapi) { done(); return; }
    const s = document.createElement("script");
    s.src = "/vendor/face-api.js";
    s.async = true;
    s.onload = () => { done().catch(reject); };
    s.onerror = () => reject(new Error("Could not load the face check. Please check your internet."));
    document.head.appendChild(s);
  }).catch((e) => { api = null; throw e; });
  return api;
}

export async function findFaces(input: HTMLVideoElement | HTMLCanvasElement, inputSize = 320, minScore = 0.5) {
  const f = await loadFaceApi();
  return f.detectAllFaces(input, new f.TinyFaceDetectorOptions({ inputSize, scoreThreshold: minScore }));
}

/** Draws a File into a canvas (turned the right way up), at most maxSide pixels */
export async function fileToCanvas(file: Blob, maxSide = 1600): Promise<HTMLCanvasElement> {
  let bmp: ImageBitmap;
  try { bmp = await createImageBitmap(file, { imageOrientation: "from-image" }); } catch { bmp = await createImageBitmap(file); }
  const s = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  return c;
}

/** Cuts a portrait (3:4) around the face, with room for hair and shoulders, at most `out` px tall */
export function cropAroundFace(src: HTMLCanvasElement, box: Box, out = 800): HTMLCanvasElement {
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2 - box.height * 0.08;
  let h = box.height * 2.3, w = h * 0.75;
  if (w > src.width) { w = src.width; h = w / 0.75; }
  if (h > src.height) { h = src.height; w = h * 0.75; }
  const x = Math.min(Math.max(cx - w / 2, 0), src.width - w);
  const y = Math.min(Math.max(cy - h / 2, 0), src.height - h);
  const scale = Math.min(1, out / h);
  const c = document.createElement("canvas");
  c.width = Math.round(w * scale); c.height = Math.round(h * scale);
  c.getContext("2d")!.drawImage(src, x, y, w, h, 0, 0, c.width, c.height);
  return c;
}

/** Sharpness (variance of the Laplacian at 512px) and brightness of a canvas */
export function sharpness(src: HTMLCanvasElement) {
  const s = Math.min(1, 512 / Math.max(src.width, src.height));
  const w = Math.max(8, Math.round(src.width * s)), h = Math.max(8, Math.round(src.height * s));
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(src, 0, 0, w, h);
  const px = ctx.getImageData(0, 0, w, h).data;
  const g = new Float32Array(w * h);
  let sum = 0;
  for (let i = 0; i < w * h; i++) { g[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]; sum += g[i]; }
  let n = 0, mean = 0, m2 = 0;
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const v = g[i - w] + g[i + w] + g[i - 1] + g[i + 1] - 4 * g[i];
      n++; const d = v - mean; mean += d / n; m2 += d * (v - mean);
    }
  return { sharp: n ? m2 / n : 0, bright: sum / (w * h) };
}

export function canvasToFile(c: HTMLCanvasElement, name: string, quality = 0.85): Promise<File | null> {
  return new Promise((r) => c.toBlob((b) => r(b ? new File([b], name, { type: "image/jpeg" }) : null), "image/jpeg", quality));
}

/**
 * A private "face print" (128 numbers, not a picture) so the committee can be warned if the same person
 * is registered twice. Loads ~6.5 MB once; if anything fails the photo still works (returns null).
 */
let printModels: Promise<void> | null = null;

/** Starts downloading the face-print files early (when the person opens the camera), so there is less to wait for later */
export function loadPrintModels(): Promise<void> {
  printModels ??= loadFaceApi().then(async (f) => {
    await Promise.all([f.nets.faceLandmark68TinyNet.loadFromUri("/models"), f.nets.faceRecognitionNet.loadFromUri("/models")]);
  }).catch((e) => { printModels = null; throw e; });
  return printModels;
}

export async function faceVector(face: HTMLCanvasElement): Promise<number[] | null> {
  try {
    const f = await loadFaceApi();
    await loadPrintModels();
    const r = await f.detectSingleFace(face, new f.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.3 })).withFaceLandmarks(true).withFaceDescriptor();
    if (!r || r.descriptor.length !== 128) return null;
    return Array.from(r.descriptor);
  } catch {
    return null;
  }
}
