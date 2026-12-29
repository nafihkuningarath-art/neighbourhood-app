import Link from "next/link";
import { Home, LogOut, UserCog } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { logout } from "@/app/actions/auth";
import { APP_NAME } from "@/lib/config";
import { LogoMark } from "@/components/Brand";
import { AdminNav } from "@/components/Nav";
import { IdleLogout } from "@/components/IdleLogout";
import { SahaiChat } from "@/components/sahai/SahaiChat";
import { firstName } from "@/lib/sahai/name";

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const { supabase, profile } = await requireAdmin();
  const [{ count }, { count: openRequests }] = await Promise.all([
    supabase.from("profiles").select("id", { count: "exact", head: true }).eq("status", "pending"),
    supabase.from("complaints").select("id", { count: "exact", head: true }).eq("status", "open"),
  ]);
  return (
    <>
      <header className="glass sticky top-0 z-20 border-b border-slate-200/70 pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-2.5 text-sm">
          <span className="flex min-w-0 flex-1 items-center gap-2.5 font-semibold text-slate-900">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white ring-1 ring-slate-200">
              <LogoMark size={28} className="size-7" />
            </span>
            <span className="truncate">{APP_NAME}</span>
            <span className="badge shrink-0 bg-brand-100 text-brand-800">Admin</span>
          </span>
          <Link prefetch={false} href="/home" className="flex items-center gap-1 rounded-full px-3 py-1.5 text-slate-700 transition hover:bg-slate-100">
            <Home className="size-4" /> <span className="hidden sm:inline">My family</span>
          </Link>
          <Link prefetch={false} href="/home/account" className="flex items-center gap-1 rounded-full px-3 py-1.5 text-slate-700 transition hover:bg-slate-100" aria-label="My account">
            <UserCog className="size-4" /> <span className="hidden sm:inline">Account</span>
          </Link>
          <form action={logout}>
            <button className="flex items-center gap-1 rounded-full px-3 py-1.5 text-slate-700 transition hover:bg-slate-100" aria-label="Log out">
              <LogOut className="size-4" /> <span className="hidden sm:inline">Log out</span>
            </button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 pt-6 pb-32">{children}</main>
      <AdminNav pending={count ?? 0} openRequests={openRequests ?? 0} />
      <SahaiChat mode="admin" name={firstName(profile.full_name)} withNav />
      <IdleLogout />
    </>
  );
}
