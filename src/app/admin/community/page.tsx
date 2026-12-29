import type { Metadata } from "next";
import Link from "next/link";
import { BarChart3, CalendarDays, ChevronRight, Droplet, HeartPulse, Megaphone, Plane, Siren, Wrench } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { NotificationToggle } from "@/components/NotificationToggle";

export const metadata: Metadata = { title: "Community" };

export default async function CommunityHub() {
  const { supabase } = await requireAdmin();
  const now = new Date().toISOString();
  const head = { count: "exact" as const, head: true };
  const [open, events, news, contacts, volunteers, blood] = await Promise.all([
    supabase.from("complaints").select("id", head).neq("status", "resolved"),
    supabase.from("events").select("id", head).gte("starts_at", now),
    supabase.from("announcements").select("id", head),
    supabase.from("emergency_contacts").select("id", head),
    supabase.from("members").select("id", head).eq("is_volunteer", true),
    supabase.from("blood_requests").select("id", head).eq("status", "pending"),
  ]);

  const items = [
    { href: "/admin/community/complaints", icon: Wrench, title: "Requests & complaints", note: `${open.count ?? 0} not solved yet`, alert: !!open.count },
    { href: "/admin/community/blood", icon: HeartPulse, title: "Blood requests", note: blood.count ? `${blood.count} to call & check` : "No new requests", alert: !!blood.count },
    { href: "/admin/community/announcements", icon: Megaphone, title: "News & announcements", note: `${news.count ?? 0} posted · add photos & PDFs` },
    { href: "/admin/community/events", icon: CalendarDays, title: "Events", note: `${events.count ?? 0} coming up` },
    { href: "/admin/community/contacts", icon: Siren, title: "Emergency contacts", note: `${contacts.count ?? 0} numbers` },
    { href: "/admin/community/directory", icon: Droplet, title: "Blood & volunteers", note: `${volunteers.count ?? 0} volunteers` },
    { href: "/admin/community/work", icon: Plane, title: "Work & abroad", note: "Who works where — country and city" },
    { href: "/admin/community/reports", icon: BarChart3, title: "Reports", note: "Charts of houses and people" },
  ];

  return (
    <>
      <PageHeader title="Community" subtitle="News, events, help and reports" />
      <div className="mb-5"><NotificationToggle compact /></div>
      <ul className="stagger grid gap-3 sm:grid-cols-2">
        {items.map(({ href, icon: Icon, title, note, alert }) => (
          <li key={href}>
            <Link prefetch={false} href={href} className={`card flex items-center gap-4 hover:border-brand-600 ${alert ? "border-accent-200 bg-accent-50" : ""}`}>
              <span className={`flex size-11 items-center justify-center rounded-xl ${alert ? "bg-accent-100 text-accent-700" : "bg-brand-100 text-brand-800"}`}>
                <Icon className="size-6" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{title}</p>
                <p className="text-sm text-slate-500">{note}</p>
              </div>
              <ChevronRight className="size-5 text-slate-400" />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
