"use client";

import { Download, Share, SquarePlus } from "lucide-react";
import { useEffect, useState } from "react";

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** "Install app" button on Android/desktop, and simple steps for iPhone */
export function InstallApp() {
  const [prompt, setPrompt] = useState<BIPEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading the browser once on load
    setInstalled(standalone);
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent) && !standalone);
    const onPrompt = (e: Event) => { e.preventDefault(); setPrompt(e as BIPEvent); };
    const onInstalled = () => setInstalled(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed) return null;

  if (prompt)
    return (
      <button className="btn-secondary w-full" onClick={async () => { await prompt.prompt(); setPrompt(null); }}>
        <Download className="size-5" /> Install the app on this phone
      </button>
    );

  if (ios)
    return (
      <div className="rounded-2xl bg-surface p-4 text-sm text-slate-700 ring-1 ring-slate-200">
        <p className="font-semibold">Install on iPhone:</p>
        <p className="mt-1 flex flex-wrap items-center gap-1">
          In Safari, tap <Share className="inline size-4" /> <b>Share</b>, then <SquarePlus className="inline size-4" />
          <b>Add to Home Screen</b>.
        </p>
      </div>
    );

  return null;
}
