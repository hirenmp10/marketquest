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
const query =
  typeof window === "undefined"
    ? null
    : new URLSearchParams(window.location.search);
const googleCallback = query?.get("oauth") === "google";
const callbackError = callback?.get("error_code") ?? query?.get("error_code");
export const expiredLink =
  callbackError === "otp_expired"
    ? typeof window !== "undefined" && window.location.pathname === "/profile"
      ? "recovery"
      : "confirmation"
    : null;

let client: Promise<SupabaseClient> | undefined;
let googleExchange: Promise<boolean> | undefined;
let emailSignInCompleted = false;

export class GoogleSignInError extends Error {
  constructor() {
    super("Google sign-in couldn’t be completed. Try again or sign in with email.");
  }
}

function cleanGoogleCallback(complete: boolean) {
  const current = new URL(window.location.href);
  for (const key of ["code", "sb_flow_id", "error", "error_code", "error_description"])
    current.searchParams.delete(key);
  // A failed callback must remain blocked after reload, including when an
  // earlier session is still stored in the browser.
  if (complete) current.searchParams.delete("oauth");
  current.hash = "";
  window.history.replaceState(window.history.state, "", current.href);
}

async function getAuthClient() {
  if (!url || !key) return null;
  client ??= import("@supabase/supabase-js")
    .then(({ createClient }) =>
      createClient(url, key, {
        auth: googleCallback
          ? { flowType: "pkce", detectSessionInUrl: false, skipAutoInitialize: true }
          : { flowType: "implicit" },
      }),
    )
    .catch((error: unknown) => {
      client = undefined;
      throw error;
    });
  return client;
}

export async function getAuth() {
  const auth = await getAuthClient();
  if (!auth || !googleCallback || emailSignInCompleted) return auth;
  googleExchange ??= (async () => {
    const code = query?.get("code");
    let complete = false;
    try {
      if (code && !callbackError && !query?.has("error") && !callback?.has("error")) {
        const result = await auth.auth.exchangeCodeForSession(code);
        complete = !result.error && Boolean(result.data.session);
      }
    } catch {
      complete = false;
    }
    cleanGoogleCallback(complete);
    await auth.auth.initialize();
    return complete;
  })();
  await googleExchange;
  return auth;
}

export async function getWorkspaceAuth() {
  const auth = await getAuth();
  if (!googleExchange) return auth;
  if (!(await googleExchange) && !emailSignInCompleted)
    throw new GoogleSignInError();
  return auth;
}

export function completeEmailSignIn() {
  if (!googleCallback) return;
  emailSignInCompleted = true;
  cleanGoogleCallback(true);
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

export async function startGoogleSignIn() {
  if (!url || !key) throw new Error("Missing authentication configuration");
  const { createClient } = await import("@supabase/supabase-js");
  // Keep email links usable across devices. Only the Google flow uses a
  // verifier stored in the browser that initiated sign-in.
  const oauth = createClient(url, key, {
    auth: {
      flowType: "pkce",
      autoRefreshToken: false,
      detectSessionInUrl: false,
      skipAutoInitialize: true,
    },
  });
  return oauth.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: new URL("/?oauth=google", location.origin).href },
  });
}
