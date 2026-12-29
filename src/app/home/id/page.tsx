import type { Metadata } from "next";
import Link from "next/link";
import QRCode from "qrcode";
import { House, UserRound } from "lucide-react";
import { requireMember } from "@/lib/auth";
import { siteOrigin } from "@/lib/origin";
import { ageFrom, showDate, showMobile } from "@/lib/format";
import type { Household, Member } from "@/lib/types";
import { APP_NAME, TAGLINE_ML } from "@/lib/config";
import { LogoMark } from "@/components/Brand";
import { PageHeader } from "@/components/PageHeader";
import { photoLinks } from "@/lib/people-files";

export const metadata: Metadata = { title: "Family ID card" };

/** The QR only holds a link to the admin page. Nobody sees data unless they are a logged-in admin. */
function qr(url: string) {
  return QRCode.toDataURL(url, { margin: 1, width: 240, errorCorrectionLevel: "M", color: { dark: "#333D23", light: "#FFFFFF" } });
}

function Photo({ url, name, className }: { url?: string; name: string; className: string }) {
  return url
    ? <img src={url} alt={name} className={`object-cover ${className}`} /> // eslint-disable-line @next/next/no-img-element
    : <span className={`flex items-center justify-center bg-brand-50 text-brand-300 ${className}`}><UserRound className="size-1/2" /></span>;
}

export default async function FamilyId() {
  const { supabase, user, profile } = await requireMember();
  const { data: house } = await supabase
    .from("households").select("*, members(*)").eq("owner_id", user.id)
    .maybeSingle<Household & { members: Member[] }>();

  if (!house) {
    return (
      <>
        <PageHeader title="Family ID card" back="/home" />
        <div className="card text-sm text-slate-600">
          Add your house details first. Your family ID card will appear here.
          <Link prefetch={false} href="/home/household" className="btn-primary mt-4 w-full"><House className="size-5" /> Add my house</Link>
        </div>
      </>
    );
  }

  const site = await siteOrigin();
  const members = [...house.members].sort((a, b) =>
    a.relation === "Head of family" ? -1 : b.relation === "Head of family" ? 1 : a.full_name.localeCompare(b.full_name));
  const head = members.find((m) => m.relation === "Head of family") ?? members[0];
  const [photos, houseQr, memberQrs] = await Promise.all([
    photoLinks(house.members), // my own family only
    qr(`${site}/admin/households/${house.id}`),
    Promise.all(members.map((m) => qr(`${site}/admin/households/${house.id}/members/${m.id}`))),
  ]);
  const place = [house.house_number && `House no. ${house.house_number}`, house.local_area].filter(Boolean).join(" · ");

  return (
    <>
      <PageHeader title="Family ID card" back="/home" subtitle="Show this to the committee when asked" />

      {/* ---------- Family card ---------- */}
      <article className="overflow-hidden rounded-3xl border border-brand-200 bg-surface shadow-sm">
        <CardTop code={house.family_code ?? "—"} label="FAMILY ID" />
        <div className="flex gap-4 p-4">
          {/* the family's QR (each person's photo is on their own card below) */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={houseQr} alt="Family QR code" className="size-28 shrink-0 rounded-2xl border border-slate-200 bg-white p-1 sm:size-32" />
          <div className="min-w-0 flex-1 text-sm">
            <p className="text-lg leading-tight font-bold">{house.house_name}</p>
            {place && <p className="text-slate-600">{place}</p>}
            <p className="mt-2"><span className="text-slate-500">Head:</span> <b>{head?.full_name ?? profile.full_name}</b></p>
            <p><span className="text-slate-500">Contact:</span> <span className="whitespace-nowrap">{showMobile(profile.mobile)}</span></p>
            <p><span className="text-slate-500">Members:</span> {house.members.length}{house.family_size ? ` of ${house.family_size}` : ""}
              {house.family_size && house.members.length < house.family_size && <span className="ml-2 badge bg-accent-50 text-accent-700">Incomplete</span>}</p>
          </div>
        </div>
      </article>

      {/* ---------- One card per person ---------- */}
      <h2 className="mt-6 mb-3 font-semibold">Family members ({members.length})</h2>
      <div className="stagger space-y-4">
        {members.map((m, i) => {
          const age = ageFrom(m.date_of_birth);
          const rows: [string, string][] = [
            ["Name", m.full_name],
            ["Relation", m.relation],
            ["Date of birth", m.date_of_birth ? showDate(m.date_of_birth) : "—"],
            ["Age", age !== null ? `${age} years` : "—"],
            ["Gender", m.gender ?? "—"],
            ["Blood group", m.blood_group ?? "—"],
            ["Family", house.house_name],
          ];
          return (
            <article key={m.id} className="overflow-hidden rounded-3xl border border-slate-200 bg-surface shadow-sm">
              <CardTop code={m.person_code} label="MEMBER ID" />
              <div className="flex gap-3 p-4 sm:gap-4">
                <Photo url={m.photo_path ? photos[m.photo_path] : undefined} name={m.full_name}
                  className="h-36 w-28 shrink-0 rounded-2xl ring-1 ring-slate-200" />
                <dl className="min-w-0 flex-1 space-y-1 text-xs">
                  {rows.map(([k, val]) => (
                    <div key={k} className="border-b border-dashed border-slate-200 pb-1 last:border-0">
                      <dt className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">{k}</dt>
                      <dd className="text-sm leading-snug font-semibold break-words text-slate-800">{val}</dd>
                    </div>
                  ))}
                </dl>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={memberQrs[i]} alt="QR code" className="size-14 shrink-0 self-start rounded-md border border-slate-200 bg-white sm:size-16" />
              </div>
            </article>
          );
        })}
      </div>
      <p className="mt-4 text-center text-xs text-slate-500">
        Tip: take a screenshot to keep it on your phone. The QR codes open these details only for committee admins.
      </p>
    </>
  );
}

function CardTop({ code, label }: { code: string; label: string }) {
  return (
    <div className="flex items-center gap-3 bg-brand-700 px-4 py-2.5 text-white">
      <LogoMark size={36} className="size-9 shrink-0 rounded-full bg-white p-0.5" />
      <div className="min-w-0">
        <p className="leading-tight font-bold">{APP_NAME}</p>
        <p className="truncate text-[11px] text-white/80">{TAGLINE_ML}</p>
      </div>
      <div className="ml-auto text-right">
        <p className="text-[9px] font-semibold tracking-widest text-white/70">{label}</p>
        <p className="rounded-lg bg-accent-500 px-2 py-0.5 font-mono text-sm font-bold tracking-wide">{code}</p>
      </div>
    </div>
  );
}
