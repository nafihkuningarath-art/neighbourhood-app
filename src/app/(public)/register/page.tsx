import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getMe, homeFor } from "@/lib/auth";
import { RegisterForm } from "@/components/AuthForms";
import { BrandHeader } from "@/components/Brand";
import { emailForAll } from "@/lib/email";

export const metadata: Metadata = { title: "Register" };

export default async function RegisterPage() {
  const { user, profile } = await getMe();
  if (user) redirect(homeFor(profile));
  return (
    <>
      <BrandHeader />
      <h1 className="text-2xl font-bold tracking-tight">Register your family</h1>
      <p className="mt-1 mb-6 text-sm text-slate-600">
        After you register, a committee admin will check and approve your account.
      </p>
      <RegisterForm confirmEmail={emailForAll()} />
    </>
  );
}
