"use client";

import { Bell, BellOff, BellRing } from "lucide-react";
import { useEffect, useState } from "react";
import { deletePushSubscription, savePushSubscription } from "@/app/actions/notify";

const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

type State = "loading" | "unsupported" | "ios-install" | "denied" | "off" | "on";

function keyToBytes(base64: string) {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** "Turn on notifications" card: works on Android, desktop, and iPhone once the app is installed */
export function NotificationToggle({ compact = false }: { compact?: boolean }) {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    (async () => {
      const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
      const standalone = window.matchMedia("(display-mode: standalone)").matches;
      if (!PUBLIC_KEY) return setState("unsupported");
      if (ios && !standalone) return setState("ios-install");
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window))
        return setState("unsupported");
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.register("/sw.js");
      const sub = await reg.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, []);

  async function turnOn() {
    setBusy(true);
    setMsg("");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off");
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(PUBLIC_KEY) });
      const res = await savePushSubscription(JSON.parse(JSON.stringify(sub)));
      if (!res.ok) {
        await sub.unsubscribe();
        setMsg("Could not turn on notifications. Please try again.");
        return;
      }
      setState("on");
      setMsg("Notifications are on for this phone.");
    } catch {
      setMsg("Could not turn on notifications on this browser.");
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await deletePushSubscription(sub.endpoint);
        await sub.unsubscribe();
      }
      setState("off");
      setMsg("Notifications are off for this phone.");
    } finally {
      setBusy(false);
    }
  }

  if (state === "loading" || state === "unsupported") return null;
  if (compact && state === "on") return null;

  return (
    <section className="card flex items-start gap-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-50 text-accent-700">
        {state === "on" ? <BellRing className="size-5" /> : state === "denied" ? <BellOff className="size-5" /> : <Bell className="size-5 origin-top animate-ring" />}
      </span>
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold text-slate-900">App notifications</p>
        {state === "ios-install" && (
          <p className="mt-0.5 text-slate-600">On iPhone, first add this app to your Home Screen (Share → Add to Home Screen), then open it from there to turn on notifications.</p>
        )}
        {state === "denied" && (
          <p className="mt-0.5 text-slate-600">Notifications are blocked. Allow them in your phone&apos;s browser settings for this site.</p>
        )}
        {state === "off" && (
          <>
            <p className="mt-0.5 text-slate-600">Get news, events and updates on your requests.</p>
            <button onClick={turnOn} disabled={busy} className="btn-primary btn-sm mt-3">
              <Bell className="size-4" /> {busy ? "Please wait…" : "Turn on notifications"}
            </button>
          </>
        )}
        {state === "on" && (
          <>
            <p className="mt-0.5 text-slate-600">On for this phone.</p>
            <button onClick={turnOff} disabled={busy} className="btn-secondary btn-sm mt-3">
              <BellOff className="size-4" /> {busy ? "Please wait…" : "Turn off"}
            </button>
          </>
        )}
        {msg && <p className="mt-2 text-xs text-slate-500">{msg}</p>}
      </div>
    </section>
  );
}
