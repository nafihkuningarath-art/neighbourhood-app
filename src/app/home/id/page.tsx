import type { Metadata } from "next";
import Link from "next/link";
import QRCode from "qrcode";
import { House } from "lucide-react";
import { requireMember } from "@/lib/auth";
import { siteOrigin } from "@/lib/origin";
import { ageFrom, showMobile } from "@/lib/format";
import type { Household, Member } from "@/lib/types";
import { APP_NAME, TAGLINE_ML } from "@/lib/config";
import { LogoMark } from "@/components/Brand";
import { PageHeader } from "@/components/PageHeader";
import { photoLinks } from "@/lib/people-files";

export const metadata: Metadata = { title: "Family ID card" };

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
          <Link href="/home/household" className="btn-primary mt-4 w-full"><House className="size-5" /> Add my house</Link>
        </div>
      </>
    );
  }

  // The QR only holds a link to the admin page for this house. Nobody sees data unless they are a logged-in admin.
  const qr = await QRCode.toDataURL(`${await siteOrigin()}/admin/households/${house.id}`, {
    margin: 1, width: 360, errorCorrectionLevel: "M", color: { dark: "#333D23", light: "#FFFFFF" },
  });
  const photos = await photoLinks(house.members); // my own family only
  const head = house.members.find((m) => m.relation === "Head of family");
  const members = [...house.members].sort((a, b) =>
    a.relation === "Head of family" ? -1 : b.relation === "Head of family" ? 1 : a.full_name.localeCompare(b.full_name));

  return (
    <>
      <PageHeader title="Family ID card" back="/home" subtitle="Show this to the committee when asked" />
      <article className="overflow-hidden rounded-3xl border border-brand-200 bg-surface shadow-sm">
        <div className="flex items-center gap-3 bg-brand-700 px-4 py-3 text-white">
          <LogoMark size={40} className="size-10 shrink-0 rounded-full bg-white p-0.5" />
          <div className="min-w-0">
            <p className="font-bold leading-tight">{APP_NAME}</p>
            <p className="truncate text-xs text-white/80">{TAGLINE_ML}</p>
          </div>
          <span className="ml-auto rounded-lg bg-accent-500 px-2.5 py-1 text-sm font-bold tracking-wide">
            {house.family_code ?? "—"}
          </span>
        </div>
        <div className="flex flex-col items-center gap-4 p-5 sm:flex-row sm:items-start">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="Family QR code" width={180} height={180} className="size-44 shrink-0 rounded-lg border border-slate-200" />
          <div className="w-full min-w-0 text-sm">
            <p className="text-lg font-bold">{house.house_name}</p>
            <p className="text-slate-600">{[house.house_number && `House no. ${house.house_number}`, house.local_area].filter(Boolean).join(" · ")}</p>
            <p className="mt-2"><span className="text-slate-500">Head of family:</span> <b>{head?.full_name ?? profile.full_name}</b></p>
            <p><span className="text-slate-500">Contact:</span> {showMobile(profile.mobile)}</p>
            <p><span className="text-slate-500">Members:</span> {house.members.length}</p>
          </div>
        </div>
        {members.length > 0 && (
          <ul className="divide-y divide-slate-100 border-t border-slate-100 px-5 text-sm">
            {members.map((m) => {
              const age = ageFrom(m.date_of_birth);
              return (
                <li key={m.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="flex min-w-0 items-center gap-2">
                    {m.photo_path && photos[m.photo_path]
                      ? <img src={photos[m.photo_path]} alt="" className="size-8 shrink-0 rounded-full object-cover" /> // eslint-disable-line @next/next/no-img-element
                      : <span className="size-8 shrink-0 rounded-full bg-brand-100" />}
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{m.full_name}</span>
                      <span className="font-mono text-xs font-semibold text-brand-700">{m.person_code}</span>
                    </span>
                  </span>
                  <span className="text-right text-slate-500">
                    {m.relation}{age !== null ? ` · ${age}` : ""}{m.blood_group ? ` · ${m.blood_group}` : ""}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </article>
      <p className="mt-4 text-center text-xs text-slate-500">
        Tip: take a screenshot to keep it on your phone. The QR code opens this family only for committee admins.
      </p>
    </>
  );
}
