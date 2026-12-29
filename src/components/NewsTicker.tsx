"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle, CalendarDays, ChevronRight, Droplet, Megaphone, Newspaper, Paperclip, Pin, Wrench,
} from "lucide-react";

export type TickerKind = "blood-request" | "complaint" | "blood" | "urgent" | "announcement" | "news" | "event";

export type TickerItem = {
  id: string;
  kind: TickerKind;
  label: string;   // e.g. "Blood needed · 30/09/2026"
  title: string;
  meta?: string;   // one short line under the title
  href: string;
  image?: string;  // small photo on the right (short-lived private link)
  pinned?: boolean;
  files?: number;  // how many photos / PDFs are attached
};

const STYLE: Record<TickerKind, { icon: typeof Newspaper; chip: string; card: string; label: string }> = {
  "blood-request": { icon: Droplet, chip: "bg-heart-600 text-white", card: "border-heart-100 bg-heart-50", label: "text-heart-700" },
  blood: { icon: Droplet, chip: "bg-heart-600 text-white", card: "border-heart-100 bg-heart-50", label: "text-heart-700" },
  urgent: { icon: AlertTriangle, chip: "bg-heart-100 text-heart-700", card: "border-heart-100 bg-surface", label: "text-heart-700" },
  complaint: { icon: Wrench, chip: "bg-accent-100 text-accent-700", card: "border-accent-200 bg-accent-50", label: "text-accent-700" },
  announcement: { icon: Megaphone, chip: "bg-brand-100 text-brand-800", card: "border-slate-200/80 bg-surface", label: "text-brand-700" },
  news: { icon: Newspaper, chip: "bg-brand-100 text-brand-800", card: "border-slate-200/80 bg-surface", label: "text-brand-700" },
  event: { icon: CalendarDays, chip: "bg-brand-700 text-white", card: "border-slate-200/80 bg-surface", label: "text-brand-700" },
};

const EVERY_MS = 4000;

/**
 * The moving bar on the dashboards: shows one item at a time and slides to
 * the next one (towards the left) every 4 seconds. Stops while you touch it.
 */
export function NewsTicker({ items, heading, allHref, glass = false }: { items: TickerItem[]; heading: string; allHref: string; glass?: boolean }) {
  const n = items.length;
  const [pos, setPos] = useState(0);          // 0..n  (n = a copy of the first item, for a smooth loop)
  const [animate, setAnimate] = useState(true);
  const [paused, setPaused] = useState(false);
  const touchX = useRef<number | null>(null);
  const resume = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (n < 2 || paused) return;
    let hop: ReturnType<typeof setTimeout> | undefined;
    const t = setInterval(() => {
      setPos((p) => {
        if (p < n) { setAnimate(true); return p + 1; }
        // the loop-back didn't finish (e.g. the app was in the background): jump to start, then slide on
        setAnimate(false);
        hop = setTimeout(() => { setAnimate(true); setPos(1); }, 40);
        return 0;
      });
    }, EVERY_MS);
    return () => { clearInterval(t); if (hop) clearTimeout(hop); };
  }, [n, paused]);

  useEffect(() => () => { if (resume.current) clearTimeout(resume.current); }, []);

  if (n === 0) return null;

  const current = pos % n;
  const slides = n > 1 ? [...items, items[0]] : items;

  function go(to: number) {
    setAnimate(true);
    setPos(((to % n) + n) % n);
  }

  function pauseForAWhile() {
    setPaused(true);
    if (resume.current) clearTimeout(resume.current);
    resume.current = setTimeout(() => setPaused(false), 6000);
  }

  return (
    <section
      aria-roledescription="carousel"
      aria-label={heading}
      className={`animate-rise ${paused ? "ticker-paused" : ""}`}
      onPointerEnter={(e) => { if (e.pointerType === "mouse") setPaused(true); }}
      onPointerLeave={(e) => { if (e.pointerType === "mouse") setPaused(false); }}
      onKeyUp={(e) => { if (e.key === "Tab") setPaused(true); }}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPaused(false); }}
    >
      <div className="mb-2 flex items-center justify-between px-1">
        <h2 className={`flex items-center gap-2 text-sm font-semibold ${glass ? "text-[#3d5220]" : "text-slate-700"}`}>
          <span className="relative flex size-2.5">
            <span className="absolute inline-flex size-full rounded-full bg-heart-600 animate-ping-soft" />
            <span className="relative inline-flex size-2.5 rounded-full bg-heart-600" />
          </span>
          {heading}
        </h2>
        <Link prefetch={false} href={allHref} className="text-xs font-semibold text-brand-700">See all</Link>
      </div>

      <div
        className="relative overflow-hidden rounded-3xl"
        onTouchStart={(e) => { touchX.current = e.touches[0].clientX; pauseForAWhile(); }}
        onTouchEnd={(e) => {
          const start = touchX.current;
          touchX.current = null;
          if (start === null || n < 2) return;
          const dx = e.changedTouches[0].clientX - start;
          if (Math.abs(dx) > 40) go(current + (dx < 0 ? 1 : -1));
        }}
      >
        <ul
          className={`flex ${animate ? "transition-[translate] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]" : ""}`}
          style={{ translate: `${-pos * 100}% 0` }}
          onTransitionEnd={() => {
            if (pos === n) { setAnimate(false); setPos(0); }
          }}
        >
          {slides.map((item, idx) => {
            const s = STYLE[item.kind];
            const Icon = s.icon;
            const hidden = idx % n !== current || (idx === n && pos !== n);
            return (
              <li key={`${item.id}-${idx}`} className="w-full shrink-0" aria-hidden={hidden}>
                <Link prefetch={false}
                  href={item.href}
                  tabIndex={hidden ? -1 : 0}
                  className={`flex h-[6.25rem] items-center gap-3 rounded-3xl border px-4 ${glass ? s.card.replace("bg-surface", "bg-white/50").replace("border-slate-200/80", "border-white/70") : s.card}`}
                >
                  <span className={`flex size-11 shrink-0 items-center justify-center rounded-2xl ${s.chip}`}>
                    <Icon className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className={`flex items-center gap-1 truncate text-[11px] font-bold uppercase tracking-wide ${s.label}`}>
                      {item.pinned && <Pin className="size-3 shrink-0" />}
                      <span className="truncate">{item.label}</span>
                    </p>
                    <p className="line-clamp-2 font-semibold leading-snug text-slate-900">{item.title}</p>
                    {(item.meta || item.files) && (
                      <p className="flex items-center gap-1 truncate text-xs text-slate-500">
                        {!!item.files && <><Paperclip className="size-3 shrink-0" /> {item.files} ·</>}
                        <span className="truncate">{item.meta}</span>
                      </p>
                    )}
                  </div>
                  {item.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.image} alt="" className="size-16 shrink-0 rounded-2xl object-cover" />
                  ) : (
                    <ChevronRight className="size-5 shrink-0 text-slate-400" />
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
        {n > 1 && (
          <span key={`${current}-${paused}`} aria-hidden
            className="ticker-progress absolute inset-x-5 bottom-0 h-0.5 rounded-full bg-brand-600/50"
            style={{ ["--tick" as string]: `${EVERY_MS}ms` }} />
        )}
      </div>

      {n > 1 && (
        <div className="mt-2 flex justify-center gap-1.5" role="tablist" aria-label="Choose item">
          {items.map((it, i) => (
            <button
              key={it.id}
              type="button"
              role="tab"
              aria-selected={i === current}
              aria-label={`Show item ${i + 1} of ${n}`}
              onClick={() => { go(i); pauseForAWhile(); }}
              className={`h-1.5 rounded-full transition-all duration-300 ${i === current ? "w-5 bg-brand-700" : "w-1.5 bg-slate-300"}`}
            />
          ))}
        </div>
      )}
    </section>
  );
}
