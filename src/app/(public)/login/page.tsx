import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getMe, homeFor } from "@/lib/auth";
import { LoginForm } from "@/components/AuthForms";
import { BrandHeader } from "@/components/Brand";
import { emailEnabled } from "@/lib/email";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { user, profile } = await getMe();
  if (user) redirect(homeFor(profile));
  const { reason } = await searchParams;
  return (
    <>
      <BrandHeader />
      <h1 className="mb-6 text-2xl font-bold tracking-tight">Log in</h1>
      <LoginForm emailReset={emailEnabled()} notice={reason === "idle" ? "You were logged out after 30 minutes of no use, to keep your data safe." : undefined} />
    </>
  );
}
