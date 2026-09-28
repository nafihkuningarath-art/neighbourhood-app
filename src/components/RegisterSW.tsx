"use client";

import { useEffect } from "react";

/** Registers the service worker (needed for app notifications and installing the app) */
export function RegisterSW() {
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
