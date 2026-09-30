import { AlertTriangle, Droplet, FileText, Megaphone, Newspaper, Pin } from "lucide-react";
import { showDateTime } from "@/lib/format";
import { POST_KIND_LABEL, type Announcement, type PostKind } from "@/lib/types";

const BADGE: Record<PostKind, { icon: typeof Newspaper; cls: string; card: string }> = {
  news: { icon: Newspaper, cls: "bg-brand-100 text-brand-800", card: "" },
  announcement: { icon: Megaphone, cls: "bg-brand-100 text-brand-800", card: "" },
  urgent: { icon: AlertTriangle, cls: "bg-heart-100 text-heart-700", card: "border-heart-100" },
  blood: { icon: Droplet, cls: "bg-heart-600 text-white", card: "border-heart-100 bg-heart-50" },
};

/** One news post: type badge, text, photos (tap to open big) and PDFs */
export function PostCard({ post, links, children }: { post: Announcement; links: Record<string, string>; children?: React.ReactNode }) {
  const kind = post.kind ?? "news";
  const { icon: Icon, cls, card } = BADGE[kind];
  const files = post.files ?? [];
  const photos = files.filter((f) => f.type.startsWith("image/") && links[f.path]);
  const docs = files.filter((f) => !f.type.startsWith("image/") && links[f.path]);
  return (
    <li id={`post-${post.id}`} className={`card scroll-mt-24 ${card || (post.is_pinned ? "border-accent-500 bg-accent-50" : "")}`}>
      <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
        <span className={`badge ${cls}`}><Icon className="size-3.5" /> {POST_KIND_LABEL[kind]}</span>
        {post.is_pinned && <span className="badge bg-accent-100 text-accent-700"><Pin className="size-3" /> Pinned</span>}
      </div>
      <p className="font-semibold">{post.title}</p>
      <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{post.body}</p>
      {photos.length > 0 && (
        <div className={`mt-3 grid gap-2 ${photos.length === 1 ? "grid-cols-1" : "grid-cols-2"}`}>
          {photos.map((f) => (
            <a key={f.path} href={links[f.path]} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-2xl bg-slate-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={links[f.path]} alt={f.name} loading="lazy"
                className={`w-full object-cover transition duration-500 hover:scale-105 ${photos.length === 1 ? "max-h-80" : "aspect-square"}`} />
            </a>
          ))}
        </div>
      )}
      {docs.length > 0 && (
        <ul className="mt-3 space-y-2">
          {docs.map((f) => (
            <li key={f.path}>
              <a href={links[f.path]} target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-surface px-3 py-2.5 text-sm font-medium hover:border-brand-600">
                <FileText className="size-5 shrink-0 text-heart-600" /> <span className="truncate">{f.name}</span>
                <span className="ml-auto shrink-0 text-xs text-slate-500">Open PDF</span>
              </a>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-xs text-slate-500">{showDateTime(post.created_at)}</p>
      {children}
    </li>
  );
}
