import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Lock, ShieldCheck, UserCheck, Users } from "lucide-react";
import { getMe, homeFor } from "@/lib/auth";
import { InstallApp } from "@/components/InstallApp";
import { LOGO_ALT } from "@/components/Brand";

export default async function Welcome() {
  const { user, profile } = await getMe();
  if (user) redirect(homeFor(profile));

  const points = [
    { icon: Users, text: "Each family keeps its own house and member details up to date." },
    { icon: UserCheck, text: "Every new registration is checked and approved by the committee." },
    { icon: Lock, text: "You only see your own family. Other families can't see your details." },
    { icon: ShieldCheck, text: "Data is stored securely in India and never shared outside the committee." },
  ];

  return (
    <div className="flex flex-1 flex-col">
      <h1 className="mx-auto flex w-64 animate-pop justify-center overflow-hidden rounded-[2rem] bg-white p-3 shadow-[0_24px_48px_-24px_rgb(91_107_58/0.45)] ring-1 ring-slate-200/70">
        <Image src="/brand/logo-full.png" alt={LOGO_ALT} width={240} height={235} loading="eager" className="h-auto w-full" />
      </h1>
      <p className="mt-4 text-center text-slate-600">
        A private, secure register of houses and families in our community, managed by the committee.
      </p>
      <ul className="stagger mt-8 space-y-3">
        {points.map(({ icon: Icon, text }) => (
          <li key={text} className="glass flex gap-3 rounded-2xl border border-slate-200/60 p-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-800">
              <Icon className="size-5" />
            </span>
            <span className="self-center text-sm text-slate-700">{text}</span>
          </li>
        ))}
      </ul>
      <div className="mt-auto space-y-3 pt-10">
        <Link href="/register" className="btn-primary w-full">Register your family</Link>
        <Link href="/login" className="btn-secondary w-full">Log in</Link>
        <InstallApp />
      </div>
    </div>
  );
}
