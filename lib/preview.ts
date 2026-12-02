import { createHash, timingSafeEqual } from "node:crypto";
import { DomainError } from "./db";

// The browser supplies Origin on JSON POSTs. Never derive the public origin
// or the user's identity from forwarding headers supplied with the request.
export function checkPreviewRequest(headers: Headers) {
  const configured = process.env.APP_ORIGIN;
  let origin: URL;
  try {
    origin = new URL(configured || "");
  } catch {
    throw new DomainError("Preview origin is not configured", 503);
  }
  if (
    origin.protocol !== "https:" ||
    origin.origin !== configured ||
    !/^[a-f0-9]{64}$/.test(process.env.MQ_PREVIEW_KEY_SHA256 || "")
  )
    throw new DomainError("Preview access is not configured", 503);
  const host = headers.get("host");
  const backend = (process.env.MQ_PREVIEW_BACKEND_HOSTS || "")
    .split(",")
    .map((h) => h.trim())
    .filter(Boolean);
  if (
    headers.get("origin") !== configured ||
    !host ||
    (host !== origin.host && !backend.includes(host))
  )
    throw new DomainError("Invalid preview host or origin", 403);
}

export function previewKeyMatches(value: string | null) {
  if (!value || value.length > 256) return false;
  const expected = process.env.MQ_PREVIEW_KEY_SHA256 || "";
  return (
    /^[a-f0-9]{64}$/.test(expected) &&
    timingSafeEqual(
      createHash("sha256").update(value).digest(),
      Buffer.from(expected, "hex"),
    )
  );
}

export class PreviewKeyRequired extends DomainError {
  constructor() {
    super("Enter the workspace preview key to open your adventure.", 401);
  }
}
