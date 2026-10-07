import Link from "next/link";
import { Camera, ChevronRight, Droplet, House, IdCard, LifeBuoy, Siren, UserPlus, Users } from "lucide-react";
import { requireMember } from "@/lib/auth";
import { ageFrom, greeting } from "@/lib/format";
import type { Household, Member } from "@/lib/types";
import { InstallApp } from "@/components/InstallApp";
import { LogoMark } from "@/components/Brand";
import { NotificationToggle } from "@/components/NotificationToggle";
import { NewsTicker } from "@/components/NewsTicker";
import { RecoveryReminder } from "@/components/RecoveryReminder";
import { FamilyProgress, FamilyReminder } from "@/components/FamilyProgress";
import { missingFor } from "@/lib/people-files";
import { residentTicker } from "@/lib/ticker";

export default async function ResidentHome() {
  const { supabase, user, profile } = await requireMember();
  const [{ data: house }, ticker] = await Promise.all([
    supabase.from("households").select("*, members(*)").eq("owner_id", user.id)
      .maybeSingle<Household & { members: Member[] }>(),
    residentTicker(supabase),
  ]);

  const members = house?.members ?? [];
  const needDetails = members.filter((m) => { const x = missingFor(m); return x.photo || x.dob; }).length;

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
        <h1 className="relative text-2xl font-bold leading-tight tracking-tight sm:text-3xl">{profile.full_name} 👋</h1>
        {house && (
          <p className="relative mt-1 text-sm text-brand-100">
            {house.house_name} · {members.length} {members.length === 1 ? "member" : "members"}
          </p>
        )}
      </header>

      <NewsTicker items={ticker} heading="What's new" allHref="/home/news" />

      <RecoveryReminder userId={user.id} />

      {house && <FamilyReminder added={members.length} total={house.family_size} />}

      {needDetails > 0 && (
        <Link href="/home/members" className="card flex items-center gap-3 border-accent-200 bg-accent-50 hover:border-accent-500">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-accent-100 text-accent-700"><Camera className="size-5" /></span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Add photos</p>
            <p className="text-sm text-slate-600">{needDetails} {needDetails === 1 ? "person needs" : "people need"} a clear photo or date of birth.</p>
          </div>
          <ChevronRight className="size-5 shrink-0 text-slate-400" />
        </Link>
      )}

      <NotificationToggle compact />

      {!house ? (
        <div className="card border-brand-600 bg-brand-50">
          <h2 className="font-semibold text-brand-900">Step 1: Add your house details</h2>
          <p className="mt-1 text-sm text-brand-900/80">Add your house name and area, then add your family members.</p>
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
                {[house.house_number && `No. ${house.house_number}`, house.local_area].filter(Boolean).join(" · ") || "Tap to add area / ward"}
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
            <FamilyProgress added={members.length} total={house.family_size} className="mt-3" />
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

      <section className="stagger grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { href: "/home/id", label: "Family ID", icon: IdCard },
          { href: "/home/help", label: "Emergency", icon: Siren },
          { href: "/home/help/new", label: "Report a problem", icon: LifeBuoy },
          { href: "/home/help/blood", label: "Need blood", icon: Droplet },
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
