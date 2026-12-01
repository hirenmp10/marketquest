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
  useEffect(() => {
    if (
      !enabled ||
      typeof Notification === "undefined" ||
      Notification.permission !== "granted"
    )
      return;
    // Only opted-in, visible workspaces check the authenticated inbox.
    const timer = window.setInterval(refresh, 300000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [enabled]);
  useEffect(() => {
    if (
      !enabled ||
      !state ||
      typeof Notification === "undefined" ||
      Notification.permission !== "granted"
    )
      return;
    const prefs = state.profile.preferences,
      zone = prefs.zone || "Asia/Kolkata",
      now = new Date();
    const date = new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
    const clock = new Intl.DateTimeFormat("en-GB", {
      timeZone: zone,
      hourCycle: "h23",
      hour: "2-digit",
      minute: "2-digit",
    }).format(now);
    const start = prefs.quietFrom || "21:00",
      end = prefs.quietUntil || "08:00";
    if (
      start > end
        ? clock >= start || clock < end
        : clock >= start && clock < end
    )
      return;
    const notice = state.notices.find(
      (n) => n.day === date && n.kind === "lesson",
    );
    if (!notice || localStorage.getItem("mq-last-reminder") === date) return;
    localStorage.setItem("mq-last-reminder", date);
    void (async () => {
      const options = {
        body: "Your next academy lesson is ready.",
        tag: "mq-daily",
      };
      const registration =
        "serviceWorker" in navigator
          ? await navigator.serviceWorker.getRegistration()
          : null;
      if (registration)
        await registration.showNotification("MarketQuest", options);
      else new Notification("MarketQuest", options);
    })().catch(() => localStorage.removeItem("mq-last-reminder"));
  }, [state, enabled]);
}
