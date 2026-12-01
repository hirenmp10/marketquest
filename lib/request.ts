import { DomainError } from "./db";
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
