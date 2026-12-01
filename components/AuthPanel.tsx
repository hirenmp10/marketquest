"use client";
import { useEffect, useState } from "react";
import { auth } from "./auth";
export default function AuthPanel({ onDone }: { onDone: () => void }) {
  const [action, set] = useState("Sign in"),
    [msg, note] = useState(""),
    [email, setEmail] = useState(""),
    [pass, password] = useState(""),
    [adult, age] = useState(false);
  useEffect(() => {
    const sub = auth?.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") set("Set new password");
    });
    return () => sub?.data.subscription.unsubscribe();
  }, []);
  if (!auth) return null;
  return (
    <form
      className="form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!auth) return;
        const result =
          action === "Sign in"
            ? await auth.auth.signInWithPassword({ email, password: pass })
            : action === "Create account"
              ? await auth.auth.signUp({ email, password: pass })
              : action === "Recover password"
                ? await auth.auth.resetPasswordForEmail(email, {
                    redirectTo: location.origin + "/profile",
                  })
                : await auth.auth.updateUser({ password: pass });
        if (result.error) note(result.error.message);
        else if (action === "Sign in" || action === "Set new password")
          onDone();
        else note("Check your email to continue.");
      }}
    >
      <label>
        Account action
        <select value={action} onChange={(e) => set(e.target.value)}>
          {[
            "Sign in",
            "Create account",
            "Recover password",
            "Set new password",
          ].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      {action !== "Set new password" && (
        <label>
          Email
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
      )}
      {action !== "Recover password" && (
        <label>
          Password
          <input
            type="password"
            required
            minLength={8}
            value={pass}
            onChange={(e) => password(e.target.value)}
          />
        </label>
      )}
      {(action === "Create account" ||
        process.env.NEXT_PUBLIC_GOOGLE_ENABLED === "true") && (
        <label className="check">
          <input
            type="checkbox"
            checked={adult}
            required={action === "Create account"}
            onChange={(e) => age(e.target.checked)}
          />
          I am 18 or older and consent to storing my learning account.
        </label>
      )}
      <button className="primary">{action}</button>
      {process.env.NEXT_PUBLIC_GOOGLE_ENABLED === "true" && (
        <button
          type="button"
          disabled={!adult}
          onClick={() =>
            auth?.auth.signInWithOAuth({
              provider: "google",
              options: { redirectTo: location.origin },
            })
          }
        >
          Continue with Google
        </button>
      )}
      <p role="status">{msg}</p>
    </form>
  );
}
