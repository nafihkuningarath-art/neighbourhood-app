import Image from "next/image";
import { LOGO_ALT } from "@/components/Brand";

/**
 * The opening animation. The real logo is cut into its own pieces (ring, leaves, hands, heart, name lines)
 * and every piece flies in and settles into place. Pure CSS, no scripts, and no animation for people
 * who turned motion off. Positions are in the 640 x 626 picture space of the original logo.
 */
const W = 640;
const H = 626;

type Piece = {
  file: string;
  x: number;
  y: number;
  w: number;
  h: number;
  from: { x: string; y: string; r: string; s: number };
  at: number; // seconds
  dur?: number;
  origin?: string;
  beat?: boolean;
};

const pieces: Piece[] = [
  { file: "ring", x: 125, y: 14, w: 375, h: 369, from: { x: "0%", y: "0%", r: "-140deg", s: 0.35 }, at: 0.15, dur: 1.1 },
  { file: "arc-l", x: 151, y: 77, w: 107, h: 272, from: { x: "-160%", y: "30%", r: "-40deg", s: 0.8 }, at: 0.65 },
  { file: "arc-r", x: 382, y: 176, w: 128, h: 216, from: { x: "150%", y: "30%", r: "40deg", s: 0.8 }, at: 0.75 },
  { file: "hand-l", x: 170, y: 200, w: 146, h: 212, from: { x: "-90%", y: "70%", r: "-18deg", s: 0.9 }, at: 1.05 },
  { file: "hand-r", x: 340, y: 201, w: 146, h: 211, from: { x: "90%", y: "70%", r: "18deg", s: 0.9 }, at: 1.15 },
  { file: "leaf-b", x: 279, y: 73, w: 47, h: 62, from: { x: "0%", y: "40%", r: "-50deg", s: 0 }, at: 1.5, origin: "50% 100%" },
  { file: "leaf-a", x: 323, y: 72, w: 86, h: 86, from: { x: "0%", y: "40%", r: "40deg", s: 0 }, at: 1.6, origin: "20% 90%" },
  { file: "heart", x: 217, y: 128, w: 214, h: 217, from: { x: "0%", y: "0%", r: "0deg", s: 0 }, at: 1.7, dur: 0.9, beat: true },
  { file: "t1", x: 39, y: 444, w: 562, h: 50, from: { x: "0%", y: "120%", r: "0deg", s: 1 }, at: 2.25, dur: 0.8 },
  { file: "t2", x: 12, y: 507, w: 614, h: 30, from: { x: "0%", y: "160%", r: "0deg", s: 1 }, at: 2.45, dur: 0.8 },
  { file: "t3", x: 101, y: 560, w: 443, h: 17, from: { x: "0%", y: "200%", r: "0deg", s: 1 }, at: 2.6, dur: 0.8 },
  { file: "t4", x: 194, y: 589, w: 257, h: 21, from: { x: "0%", y: "200%", r: "0deg", s: 1 }, at: 2.7, dur: 0.8 },
];

const sparkles = [
  { x: 14, y: 22, s: 14, at: 3.0 },
  { x: 86, y: 14, s: 11, at: 3.4 },
  { x: 93, y: 52, s: 15, at: 3.8 },
  { x: 6, y: 56, s: 10, at: 3.2 },
  { x: 50, y: 3, s: 9, at: 4.1 },
];

/** lazy = download the pieces only if they are really shown (the opening screen is hidden in a normal browser) */
export function WelcomeLogo({ lazy = false }: { lazy?: boolean }) {
  return (
    <div className="wl relative mx-auto w-full max-w-[19rem]" style={{ aspectRatio: `${W} / ${H}` }}>
      <span className="sr-only">{LOGO_ALT}</span>
      <div aria-hidden className="absolute inset-0">
        <span className="wl-glow" />
        <div className="wl-float absolute inset-0">
          {pieces.map((p) => (
            <div
              key={p.file}
              className={`wl-p${p.beat ? " wl-beat" : ""}`}
              style={{
                left: `${(p.x / W) * 100}%`,
                top: `${(p.y / H) * 100}%`,
                width: `${(p.w / W) * 100}%`,
                ["--x" as string]: p.from.x,
                ["--y" as string]: p.from.y,
                ["--r" as string]: p.from.r,
                ["--s" as string]: String(p.from.s),
                ["--t" as string]: `${p.at}s`,
                ["--d" as string]: `${p.dur ?? 0.9}s`,
                ["--o" as string]: p.origin ?? "50% 50%",
              }}
            >
              <Image src={`/brand/parts/${p.file}.webp`} alt="" width={p.w} height={p.h} unoptimized {...(lazy ? { loading: "lazy" as const } : { priority: true })} className="block h-auto w-full select-none" draggable={false} />
            </div>
          ))}
        </div>
        {sparkles.map((s, i) => (
          <span key={i} className="wl-spark" style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.s, height: s.s, ["--t" as string]: `${s.at}s` }} />
        ))}
      </div>
    </div>
  );
}
