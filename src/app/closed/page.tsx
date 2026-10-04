import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Wrench } from "lucide-react";
import { getMe, homeFor } from "@/lib/auth";
import { logout } from "@/app/actions/auth";
import { LogoMark } from "@/components/Brand";
import { APP_NAME } from "@/lib/config";

export const metadata: Metadata = { title: "Closed for maintenance" };

export default async function Closed() {
  const { user, profile, open } = await getMe();
  if (!user) redirect("/login");
  if (open) redirect(homeFor(profile));
  return (
    <main className="page-enter mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 text-center">
      <LogoMark size={72} className="mb-6 size-18 animate-pop" />
      <span className="flex size-16 items-center justify-center rounded-2xl bg-accent-100 text-accent-700">
        <Wrench className="size-8" />
      </span>
      <h1 className="mt-5 text-2xl font-bold">Closed for maintenance</h1>
      <p className="mt-3 text-slate-600">
        {APP_NAME} is closed for a short time for maintenance. Your details are safe. Please try again later.
      </p>
      <form action={logout} className="mt-8 w-full">
        <button className="btn-secondary w-full">Log out</button>
      </form>
    </main>
  );
}
