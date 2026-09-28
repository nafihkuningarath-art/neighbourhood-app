import Image from "next/image";
import Link from "next/link";
import { APP_NAME, TAGLINE_ML } from "@/lib/config";

export const LOGO_ALT = "Pazhanjana Care logo";

/** The round hands-and-heart logo on its own */
export function LogoMark({ size, className = "" }: { size: number; className?: string }) {
  return <Image src="/brand/logo-mark.png" alt={LOGO_ALT} width={size} height={size} className={className} />;
}

/** Logo + "Pazhanjana Care" + Malayalam tagline, for the Login and Register pages */
export function BrandHeader() {
  const [first, ...rest] = APP_NAME.split(" ");
  return (
    <Link href="/" className="mb-8 flex items-center gap-3">
      <LogoMark size={48} className="size-12 shrink-0" />
      <span className="leading-tight">
        <span className="block text-xl font-bold">
          <span className="text-brand-800">{first}</span>
          {rest.length > 0 && <span className="text-heart-600"> {rest.join(" ")}</span>}
        </span>
        <span lang="ml" className="block text-xs text-slate-600">{TAGLINE_ML}</span>
      </span>
    </Link>
  );
}
