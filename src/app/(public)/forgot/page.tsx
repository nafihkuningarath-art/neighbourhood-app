import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getMe, homeFor } from "@/lib/auth";
import { emailEnabled } from "@/lib/email";
import { BrandHeader } from "@/components/Brand";
import { ForgotForm } from "@/components/ForgotForm";

export const metadata: Metadata = { title: "Forgot password" };

export default async function ForgotPage() {
  const { user, profile } = await getMe();
  if (user) redirect(homeFor(profile));
  if (!emailEnabled()) redirect("/login");
  return (
    <>
      <BrandHeader />
      <h1 className="mb-6 text-2xl font-bold tracking-tight">Forgot password</h1>
      <ForgotForm />
    </>
  );
}
