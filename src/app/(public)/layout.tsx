import { SahaiChat } from "@/components/sahai/SahaiChat";

export default function PublicLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="relative min-h-dvh overflow-hidden">
      <main className="relative mx-auto flex min-h-dvh max-w-md flex-col px-5 pt-[max(2rem,env(safe-area-inset-top))] pb-10">
        {children}
      </main>
      <SahaiChat mode="public" />
    </div>
  );
}
