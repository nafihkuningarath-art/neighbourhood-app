import { FileText } from "lucide-react";
import type { PostFile } from "@/lib/types";

/** Photos (tap to open), videos (play here) and PDFs attached to a problem report */
export function FileGallery({ files, links }: { files: PostFile[] | null | undefined; links: Record<string, string> }) {
  const list = (files ?? []).filter((f) => links[f.path]);
  if (!list.length) return null;
  return (
    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
      {list.map((f) => {
        const url = links[f.path];
        if (f.type.startsWith("image/"))
          return (
            <a key={f.path} href={url} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-2xl bg-slate-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={f.name} loading="lazy" className="aspect-square w-full object-cover" />
            </a>
          );
        if (f.type.startsWith("video/"))
          return <video key={f.path} src={url} controls playsInline preload="metadata" className="aspect-square w-full rounded-2xl bg-black object-cover" />;
        return (
          <a key={f.path} href={url} target="_blank" rel="noopener noreferrer"
            className="flex aspect-square flex-col items-center justify-center gap-1 rounded-2xl border border-slate-200 bg-surface p-2 text-center text-xs font-medium hover:border-brand-600">
            <FileText className="size-7 text-heart-600" /> <span className="line-clamp-2 break-all">{f.name}</span>
          </a>
        );
      })}
    </div>
  );
}
