import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Ban, Clock, PowerOff } from "lucide-react";
import { getMe, isApproved, homeFor } from "@/lib/auth";
import { logout } from "@/app/actions/auth";
import { showMobile } from "@/lib/format";
import { LogoMark } from "@/components/Brand";
import { NotificationToggle } from "@/components/NotificationToggle";

export const metadata: Metadata = { title: "Account status" };

export default async function PendingPage() {
  const { user, profile } = await getMe();
  if (!user) redirect("/login");
  if (isApproved(profile)) redirect(homeFor(profile));

  let Icon = Clock, title = "Waiting for approval", body =
    "Thank you for registering. A committee admin will check your details and approve your account soon. " +
    "They may call you to confirm. Please check back later.";
  if (profile?.status === "rejected") {
    Icon = Ban; title = "Not approved";
    body = "Your registration was not approved. If you think this is a mistake, please contact the committee.";
  } else if (profile && !profile.is_active) {
    Icon = PowerOff; title = "Account turned off";
    body = "Your account has been turned off by the committee. Please contact them for help.";
  }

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
      {profile?.status === "pending" && profile.is_active && (
        <div className="mt-6 w-full text-left"><NotificationToggle /></div>
      )}
      <form action={logout} className="mt-8 w-full">
        <button className="btn-secondary w-full">Log out</button>
      </form>
    </main>
  );
}
