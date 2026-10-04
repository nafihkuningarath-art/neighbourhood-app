/** Browser-only helpers for uploading files straight to private storage */

/** Makes phone photos smaller (max 1600px, JPEG) so they upload fast and storage lasts */
export async function shrinkPhoto(file: File): Promise<File> {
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
    if (!blob || (blob.size >= file.size && ["image/jpeg", "image/png", "image/webp"].includes(file.type))) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}

/** Phones sometimes leave the type empty for videos: guess it from the file name */
export function fileType(f: File) {
  if (f.type) return f.type;
  const ext = f.name.split(".").pop()?.toLowerCase();
  return ext === "mov" ? "video/quicktime" : ext === "mp4" ? "video/mp4" : ext === "pdf" ? "application/pdf" : "";
}

/** Sends one file to its one-time upload link */
export async function putSigned(url: string, file: File) {
  const body = new FormData();
  body.append("cacheControl", "3600");
  body.append("", new File([file], file.name, { type: fileType(file) }));
  const res = await fetch(url, { method: "PUT", body, headers: { "x-upsert": "false" } }).catch(() => null);
  return !!res?.ok;
}
