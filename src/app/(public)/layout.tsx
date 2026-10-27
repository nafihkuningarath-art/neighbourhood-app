import { SahaiChat } from "@/components/sahai/SahaiChat";

export default function PublicLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="relative min-h-dvh overflow-hidden">
      <div aria-hidden className="blob -top-24 -left-20 size-72 bg-brand-200" />
      <div aria-hidden className="blob top-1/3 -right-24 size-72 bg-accent-100 [animation-delay:-3s]" />
      <div aria-hidden className="blob -bottom-24 left-1/4 size-64 bg-brand-100 [animation-delay:-1.5s]" />
      <main className="relative mx-auto flex min-h-dvh max-w-md flex-col px-5 pt-[max(2rem,env(safe-area-inset-top))] pb-10">
        {children}
      </main>
      <SahaiChat mode="public" />
    </div>
  );
}
