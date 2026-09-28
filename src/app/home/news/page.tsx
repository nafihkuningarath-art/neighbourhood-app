import type { Metadata } from "next";
import { CalendarDays, MapPin, Megaphone, Pin, Users } from "lucide-react";
import { requireMember } from "@/lib/auth";
import { hoursAgo, showDateTime, showEventTime } from "@/lib/format";
import type { Announcement, EventItem } from "@/lib/types";
import { PageHeader } from "@/components/PageHeader";
import { RsvpForm } from "@/components/community/RsvpForm";

export const metadata: Metadata = { title: "News & events" };

export default async function News() {
  const { supabase, user } = await requireMember();
  const since = hoursAgo(6);
  const [{ data: news }, { data: events }, { data: house }, { data: counts }] = await Promise.all([
    supabase.from("announcements").select("*").order("is_pinned", { ascending: false })
      .order("created_at", { ascending: false }).limit(30).returns<Announcement[]>(),
    supabase.from("events").select("*").gte("starts_at", since).order("starts_at").limit(20).returns<EventItem[]>(),
    supabase.from("households").select("id").eq("owner_id", user.id).maybeSingle(),
    supabase.rpc("event_counts"),
  ]);
  const { data: mine } = house
    ? await supabase.from("event_rsvps").select("event_id, going, people").eq("household_id", house.id)
    : { data: [] as { event_id: string; going: boolean; people: number }[] };
  const myAnswer = new Map((mine ?? []).map((r) => [r.event_id, r]));
  type Count = { event_id: string; families: number; people: number };
  const count = new Map(((counts ?? []) as Count[]).map((c) => [c.event_id, c]));

  return (
    <>
      <PageHeader title="News & events" subtitle="From the Pazhanjana Care committee" />
      <section className="mb-6">
        <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold"><CalendarDays className="size-5 text-brand-700" /> Upcoming events</h2>
        {!events?.length ? (
          <p className="card text-sm text-slate-500">No upcoming events.</p>
        ) : (
          <ul className="stagger space-y-3">
            {events.map((e) => {
              const c = count.get(e.id);
              const a = myAnswer.get(e.id);
              return (
                <li key={e.id} className="card">
                  <p className="text-lg font-semibold">{e.title}</p>
                  <p className="mt-1 text-sm font-medium text-brand-800">{showEventTime(e.starts_at)}</p>
                  {e.location && <p className="mt-0.5 flex items-center gap-1 text-sm text-slate-600"><MapPin className="size-4" /> {e.location}</p>}
                  {e.description && <p className="mt-2 whitespace-pre-line text-sm text-slate-700">{e.description}</p>}
                  {c && Number(c.families) > 0 && (
                    <p className="mt-2 flex items-center gap-1 text-xs text-slate-500">
                      <Users className="size-4" /> {c.families} {Number(c.families) === 1 ? "family" : "families"} · {c.people} people coming
                    </p>
                  )}
                  {house ? (
                    <RsvpForm eventId={e.id} going={a ? a.going : null} people={a?.people ?? 1} />
                  ) : (
                    <p className="mt-3 text-xs text-slate-500">Add your house details to answer.</p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold"><Megaphone className="size-5 text-brand-700" /> Announcements</h2>
        {!news?.length ? (
          <p className="card text-sm text-slate-500">No announcements yet.</p>
        ) : (
          <ul className="stagger space-y-3">
            {news.map((n) => (
              <li key={n.id} className={`card ${n.is_pinned ? "border-accent-500 bg-accent-50" : ""}`}>
                {n.is_pinned && <p className="mb-1 flex items-center gap-1 text-xs font-semibold text-accent-700"><Pin className="size-3.5" /> Pinned</p>}
                <p className="font-semibold">{n.title}</p>
                <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{n.body}</p>
                <p className="mt-2 text-xs text-slate-500">{showDateTime(n.created_at)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
