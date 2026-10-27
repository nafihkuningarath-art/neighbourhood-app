import Link from "next/link";
import { Bell, Camera, ChevronRight, Droplet, HeartHandshake, House, IdCard, LifeBuoy, Newspaper, Siren, UserPlus, Users } from "lucide-react";
import { requireMember } from "@/lib/auth";
import { ageFrom, greeting } from "@/lib/format";
import type { Household, Member } from "@/lib/types";
import { InstallApp } from "@/components/InstallApp";
import { NotificationToggle } from "@/components/NotificationToggle";
import { NewsTicker } from "@/components/NewsTicker";
import { RecoveryReminder } from "@/components/RecoveryReminder";
import { FamilyReminder } from "@/components/FamilyProgress";
import { missingFor } from "@/lib/people-files";
import { residentTicker } from "@/lib/ticker";

const RING = 138.2; // 2 * pi * 22

export default async function ResidentHome() {
  const { supabase, user, profile } = await requireMember();
  const [{ data: house }, ticker] = await Promise.all([
    supabase.from("households").select("*, members(*)").eq("owner_id", user.id)
      .maybeSingle<Household & { members: Member[] }>(),
    residentTicker(supabase),
  ]);

  const members = house?.members ?? [];
  const needDetails = members.filter((m) => { const x = missingFor(m); return x.dob; }).length;
  const total = house?.family_size ?? 0;
  const frac = total ? Math.min(1, members.length / total) : members.length ? 1 : 0;
  const left = total ? Math.max(0, total - members.length) : 0;

  const tiles = [
    { href: "/home/members", label: "My family", sub: house ? `${members.length} ${members.length === 1 ? "member" : "members"}` : "Add your family", icon: Users, warm: false },
    { href: "/home/id", label: "ID card", sub: "Show your PJ code", icon: IdCard, warm: false },
    { href: "/home/news", label: "News", sub: ticker.length ? `${ticker.length} ${ticker.length === 1 ? "update" : "updates"}` : "Announcements, events", icon: Newspaper, warm: false },
    { href: "/home/help", label: "Help", sub: "Blood and requests", icon: HeartHandshake, warm: true },
  ];
  const quick = [
    { href: "/home/help", label: "Emergency", icon: Siren },
    { href: "/home/help/blood", label: "Need blood", icon: Droplet },
    { href: "/home/help/new", label: "Report", icon: LifeBuoy },
  ];

  return (
    <>
      {/* moving glass background */}
      <div aria-hidden className="hg-bg">
        <div className="hg-blob hg-drift-a -top-10 -left-16 size-72 bg-[radial-gradient(circle,#b7cc7c_0%,rgba(183,204,124,0)_70%)]" />
        <div className="hg-blob hg-drift-b top-[38%] -right-24 size-80 bg-[radial-gradient(circle,#f2c58b_0%,rgba(242,197,139,0)_70%)]" />
        <div className="hg-blob hg-drift-a bottom-10 left-4 size-64 bg-[radial-gradient(circle,#8fb07a_0%,rgba(143,176,122,0)_70%)] [animation-delay:-6s]" />
      </div>

      <div className="page-enter space-y-4 text-[#26321a]">
        <header className="flex items-center justify-between gap-3 pt-1">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#566b34]">{greeting()},</p>
            <h1 className="truncate text-2xl font-extrabold tracking-tight sm:text-3xl">{profile.full_name}</h1>
          </div>
          <Link href="/home/news" aria-label="News and announcements" className="hg-glass relative flex size-11 shrink-0 items-center justify-center rounded-full">
            <Bell className="size-[22px] text-[#3d5220]" />
            {ticker.length > 0 && <span aria-hidden className="absolute top-2.5 right-2.5 size-2.5 rounded-full bg-[#d4622f] ring-2 ring-white/80" />}
          </Link>
        </header>

        {!house ? (
          <div className="hg-glass rounded-[26px] p-5">
            <h2 className="text-lg font-extrabold">Step 1: Add your house details</h2>
            <p className="mt-1 text-sm font-medium text-[#566b34]">Add your house name and area, then add your family members.</p>
            <Link href="/home/household" className="btn-primary mt-4 w-full">
              <House className="size-5" /> Add my house
            </Link>
          </div>
        ) : (
          <Link href="/home/id" className="hg-glass flex items-center gap-4 rounded-[26px] p-[18px]">
            <svg width="68" height="68" viewBox="0 0 56 56" role="img" aria-label={total ? `${members.length} of ${total} family members added` : `${members.length} family members added`} className="shrink-0">
              <circle cx="28" cy="28" r="22" fill="none" stroke="rgba(61,82,32,.15)" strokeWidth="6" />
              <circle
                className="hg-ring" cx="28" cy="28" r="22" fill="none" stroke={left ? "#c8743f" : "#5b7a2e"} strokeWidth="6" strokeLinecap="round" transform="rotate(-90 28 28)"
                style={{ ["--off" as string]: String(RING * (1 - frac)) }}
              />
              <text x="28" y="33" textAnchor="middle" fontSize={total ? 14 : 16} fontWeight="800" fill="#26321a">{total ? `${members.length}/${total}` : members.length}</text>
            </svg>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold tracking-wider text-[#566b34]">MY FAMILY ID</p>
              <p className="truncate text-xl font-extrabold">{house.family_code ?? house.house_name}</p>
              <p className="truncate text-[13px] font-semibold text-[#566b34]">
                {left ? `${left} more ${left === 1 ? "member" : "members"} to add` : `${house.house_name}${house.local_area ? ` · ${house.local_area}` : ""}`}
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-[rgba(120,170,70,.25)] px-2.5 py-1.5 text-xs font-bold text-[#2f5a1a]">Approved</span>
          </Link>
        )}

        <NewsTicker items={ticker} heading="What's new" allHref="/home/news" glass />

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

        <section className="grid grid-cols-2 gap-3">
          {tiles.map(({ href, label, sub, icon: Icon, warm }) => (
            <Link key={label} href={href} className="hg-glass flex flex-col gap-2.5 rounded-[22px] p-4">
              <span className={`hg-icon flex size-11 items-center justify-center rounded-2xl ${warm ? "bg-[rgba(212,98,47,.16)] text-[#c2562a]" : "bg-[rgba(91,122,46,.16)] text-[#3d5220]"}`}>
                <Icon className="size-6" />
              </span>
              <span className="text-base font-extrabold">{label}</span>
              <span className="-mt-1.5 text-xs font-semibold text-[#566b34]">{sub}</span>
            </Link>
          ))}
        </section>

        <section className="grid grid-cols-3 gap-2.5">
          {quick.map(({ href, label, icon: Icon }) => (
            <Link key={label} href={href} className="hg-glass flex flex-col items-center gap-1.5 rounded-[20px] px-2 py-3 text-center text-xs font-extrabold">
              <Icon className={`size-5 ${label === "Need blood" ? "text-[#c8442f]" : "text-[#3d5220]"}`} /> {label}
            </Link>
          ))}
        </section>

        {house && (
          <section className="hg-glass rounded-[24px] p-[18px]">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-extrabold"><Users className="size-5 text-[#3d5220]" /> My family ({members.length})</h2>
              <Link href="/home/members" className="text-sm font-bold text-[#4f6b2a]">See all</Link>
            </div>
            {members.length === 0 ? (
              <p className="mt-3 text-sm font-medium text-[#566b34]">No family members added yet.</p>
            ) : (
              <ul className="mt-3 divide-y divide-[rgba(61,82,32,.12)]">
                {members.slice(0, 5).map((m) => {
                  const age = ageFrom(m.date_of_birth);
                  return (
                    <li key={m.id} className="flex items-center gap-3 py-2.5 text-sm">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[rgba(91,122,46,.2)] text-sm font-extrabold text-[#3d5220]">{m.full_name.charAt(0).toUpperCase()}</span>
                      <span className="min-w-0 flex-1 truncate font-bold">{m.full_name}</span>
                      <span className="shrink-0 text-xs font-semibold text-[#566b34]">{m.relation}{age !== null ? ` · ${age} yrs` : ""}</span>
                    </li>
                  );
                })}
              </ul>
            )}
            <Link href="/home/members/new" className="btn-primary mt-4 w-full">
              <UserPlus className="size-5" /> Add family member
            </Link>
            <Link href="/home/household" className="mt-3 flex items-center justify-center gap-1.5 text-sm font-bold text-[#4f6b2a]">
              <House className="size-4" /> {house.house_name}{house.house_number ? ` · No. ${house.house_number}` : ""} · edit house
            </Link>
          </section>
        )}

        <InstallApp />
      </div>
    </>
  );
}
