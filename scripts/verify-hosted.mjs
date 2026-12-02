// Read-only smoke test. Supply credentials for a dedicated confirmed test account.
import { chromium, devices } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
const target = new URL(process.env.MQ_LIVE_ORIGIN || "");
if (
  target.protocol !== "https:" ||
  target.origin !== process.env.MQ_LIVE_ORIGIN ||
  !process.env.MQ_TEST_EMAIL ||
  !process.env.MQ_TEST_PASSWORD
)
  throw Error(
    "Set an exact HTTPS MQ_LIVE_ORIGIN and dedicated MQ_TEST_EMAIL / MQ_TEST_PASSWORD",
  );
const out = resolve(process.env.MQ_SCREENSHOTS || "test-results/live");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
try {
  const states = [];
  for (const form of ["desktop", "phone"]) {
    const context = await browser.newContext(
      form === "phone"
        ? devices["Pixel 7"]
        : { viewport: { width: 1440, height: 950 } },
    );
    const page = await context.newPage(),
      errors = [];
    page.on("pageerror", () => errors.push("page exception"));
    page.on("response", (r) => {
      if (
        ["script", "stylesheet", "font"].includes(r.request().resourceType()) &&
        (!r.ok() ||
          !/javascript|text\/css|font\//.test(
            r.headers()["content-type"] || "",
          ))
      )
        errors.push("asset " + r.status());
    });
    try {
      const resp = await page.goto(target.origin);
      if (
        resp?.status() !== 200 ||
        new URL(page.url()).origin !== target.origin
      )
        throw Error("Permanent origin did not return the application");
      const snapshot = page.waitForResponse(
        async (r) =>
          r.url() === target.origin + "/api/game" &&
          r.ok() &&
          (await r.json().catch(() => null))?.state?.mode === "hosted",
        { timeout: 45000 },
      );
      await page
        .getByLabel("Email", { exact: true })
        .fill(process.env.MQ_TEST_EMAIL);
      await page
        .getByLabel("Password", { exact: true })
        .fill(process.env.MQ_TEST_PASSWORD);
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      const state = (await (await snapshot).json()).state;
      states.push(
        JSON.stringify({
          name: state.profile.name,
          cash: state.wallet.cash,
          holdings: state.wallet.holdings,
          xp: state.xp,
          completed: state.completed,
          badges: state.badges,
          groups: state.groups.map((g) => g.id),
        }),
      );
      await page.locator("main h1").waitFor();
      await page.evaluate(() => document.fonts.ready.then(() => true));
      if (errors.length) throw Error("Browser rendering checks failed");
      await page.screenshot({ path: out + "/" + form + ".png" });
      console.log(form + " confirmed hosted authentication and loaded assets");
    } finally {
      await context.close();
    }
  }
  if (states[0] !== states[1])
    throw Error("Learner state differs between signed-in devices");
  console.log("Hosted website and cross-device account data verified.");
} finally {
  await browser.close();
}
