import { z } from "zod";
const common = {
  label: z.string().trim().min(1).max(100),
  asOf: z.iso.datetime({ offset: true }),
};
const economic = z.object({
  ...common,
  value: z.number().finite(),
  unit: z.string().min(1).max(32),
});
const quote = z.object({
  ...common,
  value: z.number().int().positive(),
  unit: z.literal("INR paise"),
});
export async function observations(kind: "economic" | "quote") {
  const prefix = kind === "economic" ? "ECONOMIC" : "LICENSED_QUOTES";
  const endpoint = process.env[prefix + "_URL"],
    source = process.env[prefix + "_SOURCE"],
    permission = process.env[prefix + "_PERMISSION_RECORD"];
  if (
    process.env[prefix + "_ENABLED"] !== "true" ||
    !endpoint ||
    !source ||
    !permission
  )
    return { status: "disabled", source: "", items: [] };
  try {
    const url = new URL(endpoint);
    if (url.protocol !== "https:" || url.username || url.password)
      throw Error();
    const token = process.env[prefix + "_API_KEY"];
    const r = await fetch(url, {
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
      headers: token ? { Authorization: "Bearer " + token } : {},
    });
    if (!r.ok || !r.body) throw Error();
    const chunks: Uint8Array[] = [];
    let bytes = 0;
    const reader = r.body.getReader();
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        bytes += value.length;
        if (bytes > 65536) {
          await reader.cancel();
          throw Error();
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    const schema = z.object({
      items: z.array(kind === "economic" ? economic : quote).max(40),
    });
    const rows = schema.parse(
      JSON.parse(Buffer.concat(chunks).toString("utf8")),
    ).items;
    return {
      status: "available",
      source,
      items: rows
        .filter((item) => Date.parse(item.asOf) <= Date.now())
        .slice(0, 8),
    };
  } catch {
    return { status: "unavailable", source, items: [] };
  }
}
