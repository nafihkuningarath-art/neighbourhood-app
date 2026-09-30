import type { Metadata } from "next";
import { EyeOff, Trash2 } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { deleteAnnouncement, hideFromBar } from "@/app/actions/community";
import { fileLinks } from "@/lib/files";
import type { Announcement } from "@/lib/types";
import { ActionButton } from "@/components/ActionButton";
import { PageHeader } from "@/components/PageHeader";
import { AnnouncementForm } from "@/components/community/AdminForms";
import { PostCard } from "@/components/community/PostCard";

export const metadata: Metadata = { title: "News & announcements" };

function onBar(n: Announcement, today: string, since: string) {
  return n.created_at >= since && (!n.show_until || n.show_until >= today);
}

export default async function Announcements() {
  const { supabase } = await requireAdmin();
  const { data: news } = await supabase.from("announcements").select("*")
    .order("is_pinned", { ascending: false }).order("created_at", { ascending: false }).returns<Announcement[]>();
  const links = await fileLinks(news ?? []);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  const since = new Date(Date.parse(today) - 30 * 864e5).toISOString();

  return (
    <>
      <PageHeader title="News & announcements" back="/admin/community" subtitle="Every approved family sees these, and the newest move across their dashboard" />
      <section className="card mb-6">
        <h2 className="mb-3 font-semibold">New post</h2>
        <AnnouncementForm />
      </section>
      <h2 className="mb-3 font-semibold">Posted ({news?.length ?? 0})</h2>
      {!news?.length ? <p className="card text-sm text-slate-500">Nothing posted yet.</p> : (
        <ul className="stagger space-y-3">
          {news.map((n) => (
            <PostCard key={n.id} post={n} links={links}>
              <div className="mt-3 flex flex-wrap items-start justify-end gap-2 border-t border-slate-100 pt-3">
                {onBar(n, today, since) && (
                  <ActionButton action={hideFromBar} fields={{ id: n.id }} label="Take off dashboard bar" pendingLabel="Saving…"
                    icon={<EyeOff className="size-4" />} />
                )}
                <ActionButton action={deleteAnnouncement} fields={{ id: n.id }} label="Delete" pendingLabel="Deleting…"
                  icon={<Trash2 className="size-4" />} />
              </div>
            </PostCard>
          ))}
        </ul>
      )}
    </>
  );
}
