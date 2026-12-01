import { mkdir, access, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { request } from "@playwright/test";

const port = Number(process.env.MQ_DEMO_PORT || 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw Error("Enter a valid local port");
const baseURL = "http://127.0.0.1:" + port;
const directory = process.env.MQ_FIXTURE_DIR || ".data/demo-sessions";
await mkdir(directory, { recursive: true, mode: 0o700 });
for (const suffix of ["A", "B"]) {
  const path = join(directory, "learner-" + suffix + ".json");
  const exists = await access(path).then(
    () => true,
    () => false,
  );
  const context = await request.newContext({
    baseURL,
    storageState: exists ? path : undefined,
  });
  try {
    async function command(op, data) {
      const response = await context.post("/api/game", { data: { op, data } });
      const body = await response.json();
      if (!response.ok()) throw Error(body.error || "Local command failed");
      return body.state;
    }
    const state = await command("state");
    if (state.mode !== "local")
      throw Error("Use a local demo server for fixture accounts");
    if (!state.profile.onboarded)
      await command("profile", {
        name: "Practice learner " + suffix,
        adult: true,
        share: true,
        level: "Beginner",
        goal: "Manage my allowance",
        minutes: "20",
        reminder: "18:00",
        remind: false,
        topics: "Budgeting",
        assessment: "skip",
        avatar: "Compass",
      });
    await writeFile(path, JSON.stringify(await context.storageState()), {
      mode: 0o600,
    });
    console.log("Ready: local Playwright session " + path);
  } finally {
    await context.dispose();
  }
}
