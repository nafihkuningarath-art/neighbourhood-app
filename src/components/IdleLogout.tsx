"use client";

import { useEffect } from "react";
import { logout } from "@/app/actions/auth";

const IDLE_MINUTES = 30;

/** Logs the person out after 30 minutes without touching the screen */
export function IdleLogout() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const fd = new FormData();
        fd.set("reason", "idle");
        logout(fd);
      }, IDLE_MINUTES * 60 * 1000);
    };
    const events = ["pointerdown", "keydown", "scroll", "touchstart"];
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    reset();
    return () => {
      clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, reset));
    };
  }, []);
  return null;
}
