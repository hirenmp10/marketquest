"use client";
import { useEffect, useEffectEvent } from "react";
import type { State } from "@/lib/state";
import type { Command } from "./shared";

export function useLearningReminders(state: State | null, command: Command) {
  const enabled = state?.profile.preferences.remind === "on";
  const refresh = useEffectEvent(() => {
    if (document.visibilityState === "visible" && navigator.onLine)
      void command("state");
  });
  const pushEnabled = state?.devicePush?.enabled && !state.privateLearning;
  const renew = useEffectEvent(async () => {
    const worker = await navigator.serviceWorker.getRegistration();
    const device = await worker?.pushManager?.getSubscription();
    if (device && Notification.permission === "granted")
      await command("pushConnect", { subscription: device.toJSON() });
  });
  useEffect(() => {
    if (pushEnabled && "Notification" in window && "serviceWorker" in navigator)
      void renew().catch(() => {});
  }, [pushEnabled]);
  useEffect(() => {
    if (!enabled) return;
    // Only opted-in, visible workspaces check the authenticated inbox.
    const timer = window.setInterval(refresh, 300000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [enabled]);
}
