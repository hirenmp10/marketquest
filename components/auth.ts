"use client";
import type { SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const hasAuthConfig = Boolean(url && key);
const callback =
  typeof window === "undefined"
    ? null
    : new URLSearchParams(window.location.hash.slice(1));
const recoveryToken =
  callback?.get("type") === "recovery" ? callback.get("access_token") : null;
export const openedRecoveryLink = callback?.get("type") === "recovery";

let client: Promise<SupabaseClient> | undefined;

export async function getAuth() {
  if (!url || !key) return null;
  client ??= import("@supabase/supabase-js")
    .then(({ createClient }) => createClient(url, key))
    .catch((error: unknown) => {
      client = undefined;
      throw error;
    });
  return client;
}

export async function isRecoverySession() {
  if (!recoveryToken) return false;
  const auth = await getAuth();
  // Initialization processes the callback and verifies its bearer token before
  // storing the session. Its recovery event is scheduled later.
  const initialized = await auth?.auth.initialize();
  if (!initialized || initialized.error) return false;
  const session = await auth?.auth.getSession();
  return session?.data.session?.access_token === recoveryToken;
}
