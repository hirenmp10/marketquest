import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { checkPreviewRequest, PreviewKeyRequired } from "./preview";
import { DomainError, mode, transaction, type Tx } from "./db";
import { hasAdultAdmission } from "./admission";
import { firstOnboarding } from "./onboarding";
import { learningPrivacy, productionSupabase, type PrivateLearning } from "./privacy";
import type { NextRequest } from "next/server";
export const digest = (s: string) =>
  createHash("sha256").update(s).digest("hex");

export class ProductionAdmissionRequired extends DomainError {
  constructor(message: string) {
    super(message, 403);
  }
}

function verifiedOAuthSession(token: string, metadata: Record<string, unknown>) {
  // getUser has already verified this exact access token and its project.
  const claims = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString());
  const methods = Array.isArray(claims.amr)
    ? claims.amr.map((value: { method?: string } | null) => value?.method)
    : [];
  if (methods.includes("oauth")) return true;
  if (["password", "otp", "magiclink", "recovery", "invite", "email/signup", "email_change"]
    .some((value) => methods.includes(value))) return false;
  return metadata.provider === "google" ||
    (Array.isArray(metadata.providers) && metadata.providers.includes("google"));
}

export async function hostedAccount(req: NextRequest): Promise<{
  id: string;
  privateLearning: PrivateLearning;
} | null> {
  const access = mode();
  if (access === "preview") {
    checkPreviewRequest(req.headers);
    return null;
  }
  if (access === "local") {
    const host = new URL("http://" + req.headers.get("host")).hostname;
    if (
      process.env.NODE_ENV === "production" &&
      !["localhost", "127.0.0.1", "[::1]"].includes(host)
    )
      throw new DomainError("Local demo is available only on loopback", 403);
    return null;
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key)
    throw new DomainError(
      "Hosted authentication needs Supabase configuration",
      503,
    );
  const token = req.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  if (!token) throw new DomainError("Sign in to continue", 401);
  const { data, error } = await createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  }).auth.getUser(token);
  if (
    error &&
    (error.name === "AuthRetryableFetchError" ||
      (error.status ?? 0) >= 500 ||
      error.status === 429)
  )
    throw new DomainError(
      "Sign-in service is temporarily unavailable. Try again.",
      503,
    );
  if (error || !data.user)
    throw new DomainError("Your session expired. Sign in again.", 401);
  const production = url.trim() === productionSupabase;
  const metadata = data.user.app_metadata ?? {};
  if (production) {
    if (process.env.NEXT_PUBLIC_GOOGLE_ENABLED === "true") {
      const admitted = await transaction((tx) => hasAdultAdmission(tx, data.user.id)).catch(() => false);
      if (!admitted) throw new ProductionAdmissionRequired("This workspace requires an approved invitation.");
    } else if (verifiedOAuthSession(token, metadata)) {
      throw new ProductionAdmissionRequired("Google sign-in is unavailable. Use email and password.");
    }
  }
  const privateLearning = learningPrivacy(metadata, url);
  if (privateLearning === "suspended")
    throw new ProductionAdmissionRequired("This workspace requires current consent from its parent or legal guardian.");
  return { id: data.user.id, privateLearning };
}
export async function identify(
  tx: Tx,
  verified: string | null,
  cookie?: string,
  create = false,
) {
  let id = verified,
    token: string | undefined;
  if (!id && cookie) {
    const [s] = await tx.rows<{ owner: string }>(
      "SELECT owner FROM sessions WHERE digest=? AND expires>?",
      [digest(cookie), Date.now()],
    );
    id = s?.owner;
  }
  if (!id && !create && mode() === "preview") throw new PreviewKeyRequired();
  if (!id && !create)
    throw new DomainError("Open the dashboard to start a session", 401);
  if (!id) {
    id = randomUUID();
    token = randomBytes(32).toString("hex");
  }
  const [account] = await tx.rows<{ profile_exists: number | boolean; wallet_exists: number | boolean }>(
    "SELECT EXISTS(SELECT 1 FROM profiles WHERE id=?) AS profile_exists, EXISTS(SELECT 1 FROM wallets WHERE owner=?) AS wallet_exists",
    [id, id],
  );
  if (!account.profile_exists) {
    await tx.run(
      "INSERT INTO profiles(id,created,preferences) VALUES(?,?,?) ON CONFLICT DO NOTHING",
      [id, new Date().toISOString(), verified ? JSON.stringify({ onboarding: JSON.stringify(firstOnboarding) }) : "{}"],
    );
  }
  if (!account.wallet_exists) {
    await tx.run(
      "INSERT INTO wallets(owner,cash) VALUES(?,10000000) ON CONFLICT DO NOTHING",
      [id],
    );
  }
  if (token)
    await tx.run("INSERT INTO sessions VALUES(?,?,?)", [
      digest(token),
      id,
      Date.now() + 30 * 86400000,
    ]);
  return { id, token };
}
export async function rate(tx: Tx, key: string, max: number, windowMs = 60000) {
  const slot = Math.floor(Date.now() / windowMs);
  const [r] = await tx.rows<{ slot: number; count: number }>(
    "SELECT * FROM rate_limits WHERE key=?",
    [key],
  );
  const count = Number(r?.slot) === slot ? r.count + 1 : 1;
  if (count > max)
    throw new DomainError("Please wait before trying again.", 429);
  await tx.run(
    "INSERT INTO rate_limits VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET slot=excluded.slot,count=excluded.count",
    [key, slot, count],
  );
}
export function isAdmin(id: string) {
  return (
    mode() === "hosted" &&
    (process.env.ADMIN_USER_IDS || "").split(",").includes(id)
  );
}
