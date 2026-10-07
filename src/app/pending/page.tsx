import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Ban, Clock, PowerOff } from "lucide-react";
import { cookies } from "next/headers";
import { getMe, isApproved, homeFor } from "@/lib/auth";
import { emailForAll, MAX_RECOVERY_EMAILS, readEmail, shownRecoveryEmails, VERIFY_COOKIE } from "@/lib/email";
import { createAdminClient } from "@/lib/supabase/admin";
import { RecoveryEmailCard } from "@/components/RecoveryEmailCard";
import { RegisterForm } from "@/components/AuthForms";
import { logout } from "@/app/actions/auth";
import { showMobile } from "@/lib/format";
import { LogoMark } from "@/components/Brand";
import { NotificationToggle } from "@/components/NotificationToggle";
import { FamilyProgress } from "@/components/FamilyProgress";
import Link from "next/link";

export const metadata: Metadata = { title: "Account status" };

export default async function PendingPage({ searchParams }: PageProps<"/pending">) {
  const { user, profile } = await getMe();
  const { retry } = await searchParams;
  if (!user) redirect("/login");
  if (isApproved(profile)) redirect(homeFor(profile));

  let Icon = Clock, title = "Waiting for approval", body =
    "Thank you for registering. First add ALL your family members below. After everyone is added, a committee admin will check your details and approve your account. " +
    "They may call you to confirm.";
  if (profile?.status === "rejected") {
    Icon = Ban; title = "Not approved";
    body = "Your registration was not approved. If you think this is a mistake, please contact the committee.";
  } else if (profile && !profile.is_active) {
    Icon = PowerOff; title = "Account turned off";
    body = "Your account has been turned off by the committee. Please contact them for help.";
  }

  // While waiting: confirm the recovery email typed at registration (code already sent)
  const waiting = profile?.status === "pending" && profile.is_active;
  // Details (house + own photo/ID) must be saved before the admin can approve
  let house: { house_name: string; local_area: string | null; family_code: string | null; family_size: number | null } | null = null;
  let added = 0;
  if (waiting) {
    const admin = createAdminClient();
    const { data } = await admin.from("households").select("id, house_name, local_area, family_code, family_size").eq("owner_id", user.id).maybeSingle();
    house = data;
    if (data) {
      const { count } = await admin.from("members").select("id", { count: "exact", head: true }).eq("household_id", data.id);
      added = count ?? 0;
    }
  }
  // The recovery email typed at registration (a code was sent to it if email codes are on)
  const emails = waiting ? await shownRecoveryEmails(user.id) : [];
  const codesOn = emailForAll();
  const confirmed = emails.some((e) => e.confirmed);
  const sentTo = waiting && codesOn && !confirmed ? readEmail((await cookies()).get(VERIFY_COOKIE)?.value ?? null) : null;

  return (
    <main className="page-enter mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 text-center">
      <LogoMark size={72} className="mb-6 size-18 animate-pop" />
      <span className="flex size-16 items-center justify-center rounded-2xl bg-accent-100 text-accent-700">
        <Icon className="size-8" />
      </span>
      <h1 className="mt-5 text-2xl font-bold">{title}</h1>
      <p className="mt-3 text-slate-600">{body}</p>
      {profile && (
        <p className="mt-4 text-sm text-slate-500">
          Registered as <b>{profile.full_name}</b> · {showMobile(profile.mobile)}
        </p>
      )}
      {waiting && !house && (
        <div className="mt-6 w-full text-left">
          <div className="card border-accent-200">
            <h2 className="font-semibold">Finish your registration</h2>
            <p className="mb-4 text-sm text-slate-600">
              {retry ? "Your details didn't save. Please fill them in again." : "Add your details and house so the committee can approve you."}
            </p>
            <RegisterForm mode="complete" />
          </div>
        </div>
      )}
      {waiting && house && (
        <p className="mt-4 rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-800">
          ✓ Details sent: <b>{house.house_name}</b>{house.local_area ? `, ${house.local_area}` : ""}
          {house.family_code ? ` · ${house.family_code}` : ""}
        </p>
      )}
      {waiting && house && (
        <section className="card mt-6 w-full space-y-3 border-accent-200 text-left">
          <h2 className="font-semibold">Your family</h2>
          {house.family_size ? <FamilyProgress added={added} total={house.family_size} /> : (
            <p className="text-sm text-slate-600">Tell us how many people live in your family, then add each person.</p>
          )}
          <Link href="/pending/family" className="btn-primary w-full">
            {!house.family_size ? "Add family size and members" : added < house.family_size ? "Add family members" : "See my family"}
          </Link>
          {house.family_size && added >= house.family_size && (
            <p className="rounded-2xl bg-emerald-50 p-2.5 text-center text-sm text-emerald-800">✓ Everyone is added. Waiting for the committee to approve.</p>
          )}
        </section>
      )}
      {waiting && house && (emails.length === 0 || (codesOn && !confirmed)) && (
        <div className="mt-6 w-full text-left">
          <RecoveryEmailCard emails={emails} codesOn={codesOn} max={MAX_RECOVERY_EMAILS} sentTo={sentTo}
            heading={emails.length ? "Confirm your email" : "Add your recovery email"} />
        </div>
      )}
      {waiting && house && emails.length > 0 && (!codesOn || confirmed) && (
        <p className="mt-4 w-full rounded-2xl bg-emerald-50 p-3 text-center text-sm text-emerald-800">
          ✓ Recovery email saved: <b>{emails[0].masked}</b>
        </p>
      )}
      {waiting && (
        <div className="mt-6 w-full text-left"><NotificationToggle /></div>
      )}
      <form action={logout} className="mt-8 w-full">
        <button className="btn-secondary w-full">Log out</button>
      </form>
    </main>
  );
}
