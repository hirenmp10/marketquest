import { z } from "zod";

const httpsLink = z
  .url()
  .refine((value) => new URL(value).protocol === "https:", "HTTPS required");
const item = z.object({
  headline: z.string().trim().min(1).max(180),
  source: z.string().trim().min(1).max(80),
  url: httpsLink,
  published: z.iso.datetime({ offset: true }),
  topic: z.enum(["prices", "policy", "business", "currency"]),
});
const feed = z.object({ headlines: z.array(item).max(40) });
const notes = {
  prices:
    "Compare a change in one price with broad inflation. A single observation does not establish a trend.",
  policy:
    "Policy can affect lenders, borrowers and businesses differently. Timing and transmission remain uncertain.",
  business:
    "Distinguish reported sales, profits and cash received. A change in one measure can have several explanations.",
  currency:
    "An exchange-rate change can affect importers and exporters differently. Costs, contracts and timing all matter.",
};
export type Headline = z.infer<typeof item> & { context: string };
export function licensedHeadlines(
  raw: unknown,
  permittedSources: string[],
  now = Date.now(),
): Headline[] {
  return feed
    .parse(raw)
    .headlines.filter(
      (h) =>
        permittedSources.includes(new URL(h.url).hostname) &&
        Date.parse(h.published) <= now,
    )
    .sort((a, b) => Date.parse(b.published) - Date.parse(a.published))
    .slice(0, 8)
    .map((h) => ({ ...h, context: notes[h.topic] }));
}
let cached: { expires: number; items: Headline[] } | null = null;
export async function getHeadlines() {
  const url = process.env.NEWS_METADATA_URL,
    rights = process.env.NEWS_PERMISSION_RECORD,
    hosts = process.env.NEWS_SOURCE_HOSTS;
  if (process.env.NEWS_ENABLED !== "true" || !url || !rights || !hosts)
    return { items: [], status: "disabled" };
  if (cached && cached.expires > Date.now())
    return { items: cached.items, status: "cached" };
  try {
    const endpoint = new URL(httpsLink.parse(url));
    if (endpoint.username || endpoint.password)
      throw Error("Unexpected credentials in endpoint");
    const res = await fetch(endpoint, {
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
      headers: process.env.NEWS_API_KEY
        ? { Authorization: "Bearer " + process.env.NEWS_API_KEY }
        : {},
    });
    if (!res.ok) throw Error("News provider unavailable");
    const reader = res.body?.getReader();
    if (!reader) throw Error("Empty response");
    const blocks: Uint8Array[] = [];
    let bytes = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.length;
        if (bytes > 65536) {
          await reader.cancel();
          throw Error("Oversized feed");
        }
        blocks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    const items = licensedHeadlines(
      JSON.parse(Buffer.concat(blocks).toString("utf8")),
      hosts.split(",").map((h) => h.trim().toLowerCase()),
    );
    cached = { items, expires: Date.now() + 1800000 };
    return { items, status: "current" };
  } catch {
    return { items: cached?.items || [], status: "unavailable" };
  }
}
