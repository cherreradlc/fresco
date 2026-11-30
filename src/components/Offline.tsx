"use client";

import { useEffect } from "react";

/** Registra el service worker (public/sw.js) para que la app abra sin señal. */
export default function Offline() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
