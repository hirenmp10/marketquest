import { DomainError } from "./db";

export function isolatedReviewOrigin(origin: string, env: Record<string, string | undefined> = process.env) {
  return env.MQ_ISOLATED_REVIEW === "true" &&
    env.VERCEL === "1" &&
    env.NEXT_PUBLIC_SUPABASE_URL === "https://qpfuhlnnlrhvnxakzvld.supabase.co" &&
    env.APP_ORIGIN === "https://marketquest-auth-test.vercel.app" &&
    /^marketquest-auth-test-[a-z0-9]+-marketquest\.vercel\.app$/.test(env.VERCEL_URL ?? "") &&
    origin === "https://" + env.VERCEL_URL;
}
export async function readCommand(request: Request) {
  const limit = 8192;
  if (Number(request.headers.get("content-length") || 0) > limit)
    throw new DomainError("Request too large", 413);
  const reader = request.body?.getReader();
  if (!reader) throw new DomainError("JSON required");
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.length;
      if (bytes > limit) {
        await reader.cancel();
        throw new DomainError("Request too large", 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
}
