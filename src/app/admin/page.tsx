import type { Metadata } from "next";
import Link from "next/link";
import { Baby, Building2, CalendarDays, HandHeart, PersonStanding, UserPlus, Users, Wrench } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import type { AuditRow } from "@/lib/audit";
import { auditNames } from "@/lib/audit-names";
import { ActivityList } from "@/components/ActivityList";
import { PageHeader } from "@/components/PageHeader";
import { NewsTicker } from "@/components/NewsTicker";
import { RecoveryReminder } from "@/components/RecoveryReminder";
import { adminTicker } from "@/lib/ticker";

export const metadata: Metadata = { title: "Admin dashboard" };

type Stats = {
  households: number; members: number; pending: number; approved: number;
  male: number; female: number; children: number; adults: number; seniors: number; no_dob: number;
};

export default async function AdminDashboard() {
  const { supabase, user } = await requireAdmin();
  const head = { count: "exact" as const, head: true };
  const [{ data: stats }, { data: recent }, openReq, upcoming, vols, ticker] = await Promise.all([
    supabase.rpc("admin_stats").returns<Stats>(),
    supabase.from("audit_logs").select("id, action, table_name, record_id, created_at, actor:profiles(full_name)")
      .order("created_at", { ascending: false }).limit(6).returns<AuditRow[]>(),
    supabase.from("complaints").select("id", head).neq("status", "resolved"),
    supabase.from("events").select("id", head).gte("starts_at", new Date().toISOString()),
    supabase.from("members").select("id", head).eq("is_volunteer", true),
    adminTicker(supabase),
  ]);
  const s = (stats ?? {}) as Partial<Stats>;
  const names = await auditNames(supabase, recent ?? []);

  const big = [
    { label: "Houses", value: s.households, icon: Building2, href: "/admin/households" },
    { label: "People", value: s.members, icon: Users, href: "/admin/households" },
    { label: "Waiting approval", value: s.pending, icon: UserPlus, href: "/admin/requests", alert: !!s.pending },
    { label: "Approved accounts", value: s.approved, icon: Users, href: "/admin/residents" },
  ];
  const small = [
    { label: "Male", value: s.male }, { label: "Female", value: s.female },
    { label: "Children (under 18)", value: s.children, icon: Baby },
    { label: "Adults (18–59)", value: s.adults }, { label: "Seniors (60+)", value: s.seniors, icon: PersonStanding },
    { label: "Birth date missing", value: s.no_dob },
  ];

  return (
    <>
      <div className="mb-5"><NewsTicker items={ticker} heading="Needs your attention" allHref="/admin/community" /></div>
      <div className="mb-5 empty:hidden"><RecoveryReminder userId={user.id} /></div>
      <PageHeader title="Dashboard" />
      <div className="stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
        {big.map(({ label, value, icon: Icon, href, alert }) => (
          <Link prefetch={false} key={label} href={href}
            className={`card hover:border-brand-600 ${alert ? "border-accent-200 bg-accent-50" : ""}`}>
            <Icon className={`size-6 ${alert ? "text-accent-600" : "text-brand-700"}`} />
            <p className="mt-3 text-3xl font-bold">{value ?? 0}</p>
            <p className="text-sm text-slate-600">{label}</p>
          </Link>
        ))}
      </div>
      <div className="stagger mt-3 grid grid-cols-3 gap-3">
        {[
          { label: "Open requests", value: openReq.count ?? 0, icon: Wrench, href: "/admin/community/complaints", alert: !!openReq.count },
          { label: "Upcoming events", value: upcoming.count ?? 0, icon: CalendarDays, href: "/admin/community/events" },
          { label: "Volunteers", value: vols.count ?? 0, icon: HandHeart, href: "/admin/community/directory?vol=1" },
        ].map(({ label, value, icon: Icon, href, alert }) => (
          <Link prefetch={false} key={label} href={href}
            className={`card p-3 hover:border-brand-600 ${alert ? "border-accent-200 bg-accent-50" : ""}`}>
            <Icon className={`size-5 ${alert ? "text-accent-600" : "text-accent-600"}`} />
            <p className="mt-2 text-2xl font-bold">{value}</p>
            <p className="text-xs text-slate-600">{label}</p>
          </Link>
        ))}
      </div>
      <section className="card mt-5">
        <h2 className="mb-3 font-semibold">People breakdown</h2>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
          {small.map(({ label, value }) => (
            <div key={label}>
              <dt className="text-sm text-slate-500">{label}</dt>
              <dd className="text-xl font-semibold">{value ?? 0}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="card mt-5">
        <div className="mb-1 flex items-center justify-between">
          <h2 className="font-semibold">Recent activity</h2>
          <Link prefetch={false} href="/admin/activity" className="text-sm font-semibold text-brand-700">See all</Link>
        </div>
        <ActivityList rows={recent ?? []} names={names} />
      </section>
    </>
  );
}
