import { dayIST } from "./curriculum";
import type { Tx } from "./db";

const pacificDate = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" });
const prefix = "gemini-free/";
const learnerSpacing = 15_000;
const providerPause = 60_000;

function cap(raw: string | undefined, fallback: number, ceiling: number) {
  const value = Number(raw ?? fallback);
  return Number.isSafeInteger(value) && value >= 0 ? Math.min(value, ceiling) : 0;
}

export function geminiQuotaLimits() {
  const requestsPerDay = cap(process.env.AI_MAX_DAILY_REQUESTS, 4, 300);
  return {
    requestsPerDay,
    requestsPerMinute: cap(process.env.AI_GEMINI_MAX_RPM, 1, 10),
    tokensPerMinute: cap(process.env.AI_GEMINI_MAX_TPM, 8_000, 100_000),
    learnerPerDay: cap(process.env.AI_MAX_REQUESTS_PER_USER, 3, Math.min(requestsPerDay, 20)),
    tokensPerDay: cap(process.env.AI_DAILY_BUDGET, 0, 600_000),
  };
}

type LimitRow = { key: string; slot: number; count: number };
export async function geminiQuota(tx: Tx, owner: string, now = new Date()) {
  const limits = geminiQuotaLimits();
  const day = Number(pacificDate.format(now).replaceAll("-", ""));
  const second = Math.floor(now.getTime() / 1_000);
  const learnerKey = prefix + "learner-spacing/" + owner;
  const [rows, [usage], [kill]] = await Promise.all([
    tx.rows<LimitRow>(
      "SELECT key,slot,count FROM rate_limits WHERE key IN (?,?,?) OR ((key LIKE ? OR key LIKE ?) AND slot>?)",
      [prefix + "project-day", prefix + "provider-wait", learnerKey, prefix + "rolling-rpm/%", prefix + "rolling-tpm/%", second - 60],
    ),
    tx.rows<{ tokens: number; learner: number }>(
      "SELECT COALESCE(SUM(tokens),0) AS tokens,COUNT(CASE WHEN owner=? THEN 1 END) AS learner FROM ai_usage WHERE day=? AND provider='gemini'",
      [owner, dayIST(now)],
    ),
    tx.rows<{ value: string }>("SELECT value FROM settings WHERE key='ai_disabled'"),
  ]);
  const projectDay = rows.find(({ key, slot }) => key === prefix + "project-day" && Number(slot) === day);
  const latestRequest = rows.find(({ key }) => key === learnerKey);
  const paused = rows.find(({ key }) => key === prefix + "provider-wait");
  const count = (kind: string) =>
    rows.filter((row) => row.key.startsWith(prefix + kind)).reduce((total, row) => total + Number(row.count), 0);
  const remaining = {
    requestsPerDay: Math.max(0, limits.requestsPerDay - Number(projectDay?.count ?? 0)),
    requestsPerMinute: Math.max(0, limits.requestsPerMinute - count("rolling-rpm/")),
    tokensPerMinute: Math.max(0, limits.tokensPerMinute - count("rolling-tpm/")),
    learnerPerDay: Math.max(0, limits.learnerPerDay - Number(usage.learner)),
    tokensPerDay: Math.max(0, limits.tokensPerDay - Number(usage.tokens)),
  };
  const retryAfterMs = Math.max(0, Number(latestRequest?.slot ?? 0) + learnerSpacing - now.getTime(), Number(paused?.slot ?? 0) - now.getTime());
  return { limits, remaining, retryAfterMs, paused: kill?.value === "true", day, second, learnerKey, rows };
}

export type GeminiQuotaStatus = Pick<Awaited<ReturnType<typeof geminiQuota>>, "limits" | "remaining" | "retryAfterMs" | "paused">;

async function writeCounter(tx: Tx, key: string, slot: number, count: number) {
  await tx.run(
    "INSERT INTO rate_limits VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET slot=excluded.slot,count=excluded.count",
    [key, slot, count],
  );
}

export async function reserveGeminiQuota(tx: Tx, owner: string, tokens: number, now = new Date()) {
  const quota = await geminiQuota(tx, owner, now);
  const { remaining, limits, day, second, learnerKey, rows } = quota;
  if (quota.paused || quota.retryAfterMs || !remaining.requestsPerDay ||
      !remaining.requestsPerMinute || !remaining.learnerPerDay ||
      remaining.tokensPerMinute < tokens || remaining.tokensPerDay < tokens)
    return false;

  const rpmKey = prefix + "rolling-rpm/" + second % 60;
  const tpmKey = prefix + "rolling-tpm/" + second % 60;
  const usedThisSecond = (key: string) => Number(rows.find((row) => row.key === key && Number(row.slot) === second)?.count ?? 0);
  await writeCounter(tx, prefix + "project-day", day, limits.requestsPerDay - remaining.requestsPerDay + 1);
  await writeCounter(tx, rpmKey, second, usedThisSecond(rpmKey) + 1);
  await writeCounter(tx, tpmKey, second, usedThisSecond(tpmKey) + tokens);
  await writeCounter(tx, learnerKey, now.getTime(), 1);
  return true;
}

export function pauseGemini(tx: Tx, now = Date.now()) {
  return writeCounter(tx, prefix + "provider-wait", now + providerPause, 1);
}
