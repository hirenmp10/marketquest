"use client";

import { useEffect, useEffectEvent, useState } from "react";
import type { GeminiQuotaStatus } from "@/lib/gemini-quota";
import { useGame } from "./shared";

export function useGeminiQuota() {
  const { cmd } = useGame();
  const [quota, setQuota] = useState<GeminiQuotaStatus | null>(null);
  const [version, setVersion] = useState(0);
  const load = useEffectEvent(async () => {
    const answer = await cmd<GeminiQuotaStatus | null>("aiQuota");
    if (answer) setQuota(answer.result);
  });
  const refresh = () => setVersion((value) => value + 1);

  useEffect(() => {
    if (process.env.NEXT_PUBLIC_GEMINI_PILOT !== "true") return;
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [version]);

  useEffect(() => {
    if (process.env.NEXT_PUBLIC_GEMINI_PILOT !== "true") return;
    const onFocus = () => setVersion((value) => value + 1);
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);

  useEffect(() => {
    const delay = quota?.retryAfterMs ?? 0;
    if (delay <= 0) return;
    const timer = window.setTimeout(() => setVersion((value) => value + 1), delay + 250);
    return () => window.clearTimeout(timer);
  }, [quota]);

  return { quota, refresh };
}

export function GeminiQuota({ quota, refresh }: { quota: GeminiQuotaStatus; refresh: () => void }) {
  const { remaining, limits, paused, retryAfterMs } = quota;
  return (
    <details className="financials">
      <summary aria-live="polite">Gemini requests left today: {remaining.learnerPerDay} of {limits.learnerPerDay}</summary>
      <p>
        Shared capacity: {remaining.requestsPerDay} of {limits.requestsPerDay} requests today,{" "}
        {remaining.requestsPerMinute} of {limits.requestsPerMinute} in the rolling minute.
        The app has {remaining.tokensPerDay.toLocaleString("en-IN")} daily tokens and{" "}
        {remaining.tokensPerMinute.toLocaleString("en-IN")} rolling-minute tokens available.
      </p>
      {(paused || retryAfterMs > 0) && <p>New Gemini requests are temporarily paused. Saved replies and local practice remain available.</p>}
      <small>
        These are MarketQuest limits. Your daily allowance and the token budget reset at midnight IST.
        The shared daily request limit resets at midnight Pacific time.
      </small>
      <button type="button" className="secondary" onClick={refresh}>Refresh limits</button>
    </details>
  );
}
