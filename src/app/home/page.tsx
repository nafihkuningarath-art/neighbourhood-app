import Link from "next/link";
import { CalendarDays, ChevronRight, House, IdCard, LifeBuoy, Megaphone, Pin, Siren, UserPlus, Users } from "lucide-react";
import { requireMember } from "@/lib/auth";
import { ageFrom, greeting, hoursAgo, showDate, showEventTime } from "@/lib/format";
import type { Announcement, EventItem, Household, Member } from "@/lib/types";
import { InstallApp } from "@/components/InstallApp";
import { LogoMark } from "@/components/Brand";
import { NotificationToggle } from "@/components/NotificationToggle";

export default async function ResidentHome() {
  const { supabase, user, profile } = await requireMember();
  const since = hoursAgo(6);
  const [{ data: house }, { data: news }, { data: nextEvent }] = await Promise.all([
    supabase.from("households").select("*, members(*)").eq("owner_id", user.id)
      .maybeSingle<Household & { members: Member[] }>(),
    supabase.from("announcements").select("*").order("is_pinned", { ascending: false })
      .order("created_at", { ascending: false }).limit(1).maybeSingle<Announcement>(),
    supabase.from("events").select("*").gte("starts_at", since).order("starts_at").limit(1).maybeSingle<EventItem>(),
  ]);

  const members = house?.members ?? [];
  const firstName = profile.full_name.split(" ")[0];

  return (
    <div className="page-enter space-y-5">
      <header className="relative overflow-hidden rounded-[2rem] bg-brand-800 px-5 pt-5 pb-6 text-white">
        <div aria-hidden className="blob -top-16 -right-10 size-48 bg-brand-400 opacity-60" />
        <div aria-hidden className="blob -bottom-20 -left-10 size-44 bg-accent-500 opacity-30 [animation-delay:-2s]" />
        <div className="relative flex items-center justify-between">
          <span className="flex size-11 items-center justify-center rounded-full bg-white/95 shadow-sm">
            <LogoMark size={34} className="size-[34px]" />
          </span>
          {house?.family_code && (
            <Link href="/home/id" className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold tracking-wide backdrop-blur transition hover:bg-white/25">
              {house.family_code}
            </Link>
          )}
        </div>
        <p className="relative mt-5 text-sm text-brand-100">{greeting()},</p>
        <h1 className="relative text-3xl font-bold tracking-tight">{firstName} 👋</h1>
        {house && (
          <p className="relative mt-1 text-sm text-brand-100">
            {house.house_name} · {members.length} {members.length === 1 ? "member" : "members"}
          </p>
        )}
      </header>

      <NotificationToggle compact />

      {!house ? (
        <div className="card border-brand-600 bg-brand-50">
          <h2 className="font-semibold text-brand-900">Step 1: Add your house details</h2>
          <p className="mt-1 text-sm text-brand-900/80">Add your house name and number, then add your family members.</p>
          <Link href="/home/household" className="btn-primary mt-4 w-full">
            <House className="size-5" /> Add my house
          </Link>
        </div>
      ) : (
        <>
          <Link href="/home/household" className="card flex items-center gap-4 hover:border-brand-600">
            <span className="flex size-12 items-center justify-center rounded-xl bg-brand-100 text-brand-800">
              <House className="size-6" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{house.house_name}
                {house.family_code && <span className="ml-2 badge bg-accent-50 text-accent-700">{house.family_code}</span>}
              </p>
              <p className="truncate text-sm text-slate-500">
                No. {house.house_number}{house.local_area ? ` · ${house.local_area}` : ""}
              </p>
            </div>
            <ChevronRight className="size-5 text-slate-400" />
          </Link>

          <section className="card">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-semibold">
                <Users className="size-5 text-brand-700" /> My family ({members.length})
              </h2>
              <Link href="/home/members" className="text-sm font-semibold text-brand-700">See all</Link>
            </div>
            {members.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">No family members added yet.</p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100">
                {members.slice(0, 5).map((m) => {
                  const age = ageFrom(m.date_of_birth);
                  return (
                    <li key={m.id} className="flex justify-between py-2.5 text-sm">
                      <span className="font-medium">{m.full_name}</span>
                      <span className="text-slate-500">{m.relation}{age !== null ? ` · ${age} yrs` : ""}</span>
                    </li>
                  );
                })}
              </ul>
            )}
            <Link href="/home/members/new" className="btn-primary mt-4 w-full">
              <UserPlus className="size-5" /> Add family member
            </Link>
          </section>
        </>
      )}

      {(nextEvent || news) && (
        <section className="space-y-3">
          {nextEvent && (
            <Link href="/home/news" className="card flex items-start gap-3 hover:border-brand-600">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-800">
                <CalendarDays className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Next event</p>
                <p className="font-semibold">{nextEvent.title}</p>
                <p className="text-sm text-brand-800">{showEventTime(nextEvent.starts_at)}</p>
              </div>
              <ChevronRight className="mt-2 size-5 text-slate-400" />
            </Link>
          )}
          {news && (
            <Link href="/home/news" className={`card flex items-start gap-3 hover:border-brand-600 ${news.is_pinned ? "border-accent-500 bg-accent-50" : ""}`}>
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-100 text-accent-700">
                {news.is_pinned ? <Pin className="size-5" /> : <Megaphone className="size-5" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Latest news · {showDate(news.created_at)}</p>
                <p className="font-semibold">{news.title}</p>
                <p className="line-clamp-2 text-sm text-slate-600">{news.body}</p>
              </div>
              <ChevronRight className="mt-2 size-5 text-slate-400" />
            </Link>
          )}
        </section>
      )}

      <section className="stagger grid grid-cols-3 gap-3">
        {[
          { href: "/home/id", label: "Family ID", icon: IdCard },
          { href: "/home/help", label: "Emergency", icon: Siren },
          { href: "/home/help/new", label: "Report a problem", icon: LifeBuoy },
        ].map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className="card flex flex-col items-center gap-2 p-3 text-center text-xs font-semibold hover:border-brand-600">
            <Icon className="size-6 text-brand-700" /> {label}
          </Link>
        ))}
      </section>
      <InstallApp />
    </div>
  );
}
