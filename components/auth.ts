"use client";
import type { SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const hasAuthConfig = Boolean(url && key);
export const openedRecoveryLink =
  typeof window !== "undefined" &&
  new URLSearchParams(window.location.hash.slice(1)).get("type") === "recovery";

let client: Promise<SupabaseClient> | undefined;
let recoverySession = false;

export async function getAuth() {
  if (!url || !key) return null;
  client ??= import("@supabase/supabase-js")
    .then(({ createClient }) => {
      const auth = createClient(url, key);
      if (openedRecoveryLink) {
        auth.auth.onAuthStateChange((event) => {
          if (event === "PASSWORD_RECOVERY") recoverySession = true;
          if (event === "SIGNED_OUT") recoverySession = false;
        });
      }
      return auth;
    })
    .catch((error: unknown) => {
      client = undefined;
      throw error;
    });
  return client;
}

export async function isRecoverySession() {
  if (!openedRecoveryLink) return false;
  const auth = await getAuth();
  await auth?.auth.getSession();
  return recoverySession;
}
