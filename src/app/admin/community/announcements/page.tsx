import type { Metadata } from "next";
import { Pin, Trash2 } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { deleteAnnouncement } from "@/app/actions/community";
import { showDateTime } from "@/lib/format";
import type { Announcement } from "@/lib/types";
import { ActionButton } from "@/components/ActionButton";
import { PageHeader } from "@/components/PageHeader";
import { AnnouncementForm } from "@/components/community/AdminForms";

export const metadata: Metadata = { title: "Announcements" };

export default async function Announcements() {
  const { supabase } = await requireAdmin();
  const { data: news } = await supabase.from("announcements").select("*")
    .order("is_pinned", { ascending: false }).order("created_at", { ascending: false }).returns<Announcement[]>();

  return (
    <>
      <PageHeader title="Announcements" back="/admin/community" subtitle="Every approved family sees these in the app" />
      <section className="card mb-6">
        <h2 className="mb-3 font-semibold">New announcement</h2>
        <AnnouncementForm />
      </section>
      <h2 className="mb-3 font-semibold">Posted ({news?.length ?? 0})</h2>
      {!news?.length ? <p className="card text-sm text-slate-500">Nothing posted yet.</p> : (
        <ul className="stagger space-y-3">
          {news.map((n) => (
            <li key={n.id} className={`card ${n.is_pinned ? "border-accent-500 bg-accent-50" : ""}`}>
              {n.is_pinned && <p className="mb-1 flex items-center gap-1 text-xs font-semibold text-accent-700"><Pin className="size-3.5" /> Pinned</p>}
              <p className="font-semibold">{n.title}</p>
              <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{n.body}</p>
              <div className="mt-3 flex items-center justify-between gap-3">
                <p className="text-xs text-slate-500">{showDateTime(n.created_at)}</p>
                <ActionButton action={deleteAnnouncement} fields={{ id: n.id }} label="Delete" pendingLabel="Deleting…"
                  icon={<Trash2 className="size-4" />} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
