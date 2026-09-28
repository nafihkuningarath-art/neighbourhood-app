"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Users, UserCog, LayoutDashboard, UserPlus, Building2, Settings, ShieldCheck, Megaphone, LifeBuoy, HeartHandshake } from "lucide-react";

type Item = { href: string; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number };

function BottomBar({ items }: { items: Item[] }) {
  const path = usePathname();
  return (
    <nav className="pointer-events-none fixed inset-x-0 bottom-0 z-20 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <ul className="glass pointer-events-auto mx-auto flex max-w-xl animate-rise rounded-[1.75rem] border border-slate-200/70 p-1.5 shadow-[0_12px_32px_-12px_rgb(42_38_30/0.35)]">
        {items.map(({ href, label, icon: Icon, badge }) => {
          const active = href === path || (href !== "/home" && href !== "/admin" && path.startsWith(href));
          return (
            <li key={href} className="min-w-0 flex-1">
              <Link href={href} aria-current={active ? "page" : undefined}
                className={`group relative flex flex-col items-center gap-0.5 rounded-2xl py-1.5 text-[11px] font-semibold transition-colors duration-300 sm:text-xs ${active ? "text-brand-800" : "text-slate-500 hover:text-slate-800"}`}>
                <span className={`flex h-8 w-12 items-center justify-center rounded-full transition-all duration-300 ease-[var(--ease-spring)] ${active ? "scale-100 bg-brand-100" : "scale-90 bg-transparent group-hover:bg-slate-100 group-active:scale-75"}`}>
                  <Icon className={`size-[22px] transition-transform duration-300 ${active ? "-translate-y-px" : ""}`} />
                </span>
                <span className="truncate">{label}</span>
                {!!badge && (
                  <span className="absolute top-0.5 left-1/2 ml-2.5 animate-pop rounded-full bg-accent-600 px-1.5 text-[10px] leading-4 font-bold text-white ring-2 ring-surface">
                    {badge}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function ResidentNav({ isAdmin }: { isAdmin: boolean }) {
  const items: Item[] = [
    { href: "/home", label: "Home", icon: Home },
    { href: "/home/members", label: "Family", icon: Users },
    { href: "/home/news", label: "News", icon: Megaphone },
    { href: "/home/help", label: "Help", icon: LifeBuoy },
    { href: "/home/account", label: "Account", icon: UserCog },
  ];
  if (isAdmin) items.push({ href: "/admin", label: "Admin", icon: ShieldCheck });
  return <BottomBar items={items} />;
}

export function AdminNav({ pending, openRequests = 0 }: { pending: number; openRequests?: number }) {
  return (
    <BottomBar
      items={[
        { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
        { href: "/admin/requests", label: "Requests", icon: UserPlus, badge: pending },
        { href: "/admin/households", label: "Houses", icon: Building2 },
        { href: "/admin/residents", label: "People", icon: Users },
        { href: "/admin/community", label: "Community", icon: HeartHandshake, badge: openRequests },
        { href: "/admin/settings", label: "Settings", icon: Settings },
      ]}
    />
  );
}
