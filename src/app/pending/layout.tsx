import type { ReactNode } from "react";
import { getMe } from "@/lib/auth";
import { SahaiChat } from "@/components/sahai/SahaiChat";
import { firstName } from "@/lib/sahai/name";

/** People waiting for approval get Sahai too (it explains the family steps) */
export default async function PendingLayout({ children }: { children: ReactNode }) {
  const { user, profile } = await getMe();
  return (
    <>
      {children}
      {user && profile && <SahaiChat mode="waiting" name={firstName(profile.full_name)} />}
    </>
  );
}
