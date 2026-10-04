import type { Metadata } from "next";
import { MapPin, Trash2 } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { deleteEvent } from "@/app/actions/community";
import { hoursAgo, showEventTime } from "@/lib/format";
import type { EventItem } from "@/lib/types";
import { ActionButton } from "@/components/ActionButton";
import { PageHeader } from "@/components/PageHeader";
import { EventForm } from "@/components/community/AdminForms";

export const metadata: Metadata = { title: "Events" };

type Rsvp = {
  event_id: string; going: boolean; people: number;
  households: { house_name: string; house_number: string | null; family_code: string | null } | null;
};

export default async function Events() {
  const { supabase } = await requireAdmin();
  const since = hoursAgo(6);
  const [{ data: upcoming }, { data: past }, { data: rsvps }] = await Promise.all([
    supabase.from("events").select("*").gte("starts_at", since).order("starts_at").returns<EventItem[]>(),
    supabase.from("events").select("*").lt("starts_at", since).order("starts_at", { ascending: false }).limit(10).returns<EventItem[]>(),
    supabase.from("event_rsvps").select("event_id, going, people, households(house_name, house_number, family_code)").returns<Rsvp[]>(),
  ]);
  const byEvent = new Map<string, Rsvp[]>();
  for (const r of rsvps ?? []) byEvent.set(r.event_id, [...(byEvent.get(r.event_id) ?? []), r]);

  const EventCard = ({ e, old }: { e: EventItem; old?: boolean }) => {
    const answers = byEvent.get(e.id) ?? [];
    const yes = answers.filter((a) => a.going);
    const people = yes.reduce((n, a) => n + a.people, 0);
    return (
      <li className={`card ${old ? "opacity-75" : ""}`}>
        <p className="text-lg font-semibold">{e.title}</p>
        <p className="text-sm font-medium text-brand-800">{showEventTime(e.starts_at)}</p>
        {e.location && <p className="flex items-center gap-1 text-sm text-slate-600"><MapPin className="size-4" /> {e.location}</p>}
        <p className="mt-2 text-sm">
          <b>{yes.length}</b> {yes.length === 1 ? "family" : "families"} coming · <b>{people}</b> people
          <span className="text-slate-500"> · {answers.length - yes.length} said no</span>
        </p>
        {yes.length > 0 && (
          <details className="mt-2 text-sm">
            <summary className="cursor-pointer font-semibold text-brand-700">See who is coming</summary>
            <ul className="mt-2 divide-y divide-slate-100">
              {yes.map((a, i) => (
                <li key={i} className="flex justify-between py-1.5">
                  <span>{a.households?.house_name ?? "—"} <span className="text-slate-500">({a.households?.family_code ?? a.households?.house_number})</span></span>
                  <span className="font-medium">{a.people}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
        <div className="mt-3">
          <ActionButton action={deleteEvent} fields={{ id: e.id }} label="Delete event" pendingLabel="Deleting…" icon={<Trash2 className="size-4" />} />
        </div>
      </li>
    );
  };

  return (
    <>
      <PageHeader title="Events" back="/admin/community" subtitle="Families can say if they are coming" />
      <section className="card mb-6">
        <h2 className="mb-3 font-semibold">New event</h2>
        <EventForm />
      </section>
      <h2 className="mb-3 font-semibold">Coming up ({upcoming?.length ?? 0})</h2>
      {!upcoming?.length ? <p className="card text-sm text-slate-500">No upcoming events.</p> : (
        <ul className="stagger space-y-3">{upcoming.map((e) => <EventCard key={e.id} e={e} />)}</ul>
      )}
      {!!past?.length && (
        <>
          <h2 className="mb-3 mt-6 font-semibold">Past events</h2>
          <ul className="stagger space-y-3">{past.map((e) => <EventCard key={e.id} e={e} old />)}</ul>
        </>
      )}
    </>
  );
}
