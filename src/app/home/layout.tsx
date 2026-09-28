import { requireMember } from "@/lib/auth";
import { ResidentNav } from "@/components/Nav";
import { IdleLogout } from "@/components/IdleLogout";

export default async function ResidentLayout({ children }: LayoutProps<"/home">) {
  const { profile } = await requireMember();
  return (
    <>
      <main className="mx-auto max-w-3xl px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-32">{children}</main>
      <ResidentNav isAdmin={profile.role === "admin"} />
      <IdleLogout />
    </>
  );
}
