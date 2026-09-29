import type { Metadata } from "next";

export const metadata: Metadata = { title: "Console", robots: { index: false, follow: false } };

export default function OwnerLayout({ children }: LayoutProps<"/owner">) {
  return <main className="page-enter mx-auto max-w-4xl px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-16">{children}</main>;
}
