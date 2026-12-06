import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, devices } from "@playwright/test";

const origin = new URL(process.env.MQ_LIVE_ORIGIN);
assert.equal(origin.protocol, "https:");
const browser = await chromium.launch();
const results = [];
const output = "test-results/public";
await mkdir(output, { recursive: true });

try {
  for (const [device, options] of [
    ["desktop", { viewport: { width: 1440, height: 950 } }],
    ["pixel", devices["Pixel 7"]],
    ["iphone", devices["iPhone 13"]],
  ]) {
    const context = await browser.newContext(options);
    const page = await context.newPage();
    const failures = [];
    let workspaceRequests = 0;
    page.on("pageerror", (error) => failures.push(error.message));
    page.on("response", (response) => {
      const url = new URL(response.url());
      if (url.origin !== origin.origin) return;
      if (url.pathname === "/api/game") workspaceRequests++;
      if (response.status() >= 400)
        failures.push(url.pathname + " " + response.status());
    });
    if (device === "pixel") {
      const cdp = await context.newCDPSession(page);
      await cdp.send("Network.enable");
      await cdp.send("Network.emulateNetworkConditions", {
        offline: false,
        latency: 75,
        downloadThroughput: 200000,
        uploadThroughput: 93750,
      });
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    }
    await page.addInitScript(() => {
      window.mqPaint = { lcpMs: 0, cls: 0 };
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries())
          window.mqPaint.lcpMs = entry.startTime;
      }).observe({ type: "largest-contentful-paint", buffered: true });
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (!entry.hadRecentInput) window.mqPaint.cls += entry.value;
        }
      }).observe({ type: "layout-shift", buffered: true });
    });
    const response = await page.goto(origin.href, { waitUntil: "networkidle" });
    assert.equal(response?.status(), 200, "Public landing page");
    await page.getByRole("heading", { name: "Sign in", exact: true }).waitFor();
    if (origin.hostname === "marketquest-two.vercel.app") {
      assert.equal(await page.getByRole("button", { name: "Continue with Google" }).count(), 0);
      const manifest = await context.request.get(new URL("/manifest.webmanifest", origin).href);
      assert.equal(manifest.status(), 200, "Installed-app manifest");
      assert.equal((await manifest.json()).display, "standalone");
      const worker = await context.request.get(new URL("/sw.js", origin).href);
      assert.equal(worker.status(), 200, "Installed-app service worker");
      const workspace = await context.request.post(new URL("/api/game", origin).href, {
        data: { op: "state" },
      });
      assert.equal(workspace.status(), 401, "Anonymous access to workspace data");
    }
    await page
      .getByRole("heading", { name: /Get better with money/ })
      .waitFor();
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    const metrics = await page.evaluate(() => window.mqPaint);
    await page.screenshot({ path: output + "/" + device + ".png" });
    if (origin.hostname === "marketquest-two.vercel.app") {
      await page.getByRole("link", { name: "Terms & privacy", exact: true }).click();
      await page.getByRole("heading", { name: "Younger learners", exact: true }).waitFor();
      const contact = page.getByRole("link", { name: "marketquest.noreply@gmail.com", exact: true });
      await contact.waitFor();
      assert.equal(await contact.getAttribute("href"), "mailto:marketquest.noreply@gmail.com");
      assert.match(await page.locator("main").innerText(), /MarketQuest Privacy & Support/);
      await page.getByRole("link", { name: "Back to sign in", exact: true }).click();
      await page.getByRole("heading", { name: "Sign in", exact: true }).waitFor();
    }
    await page
      .getByRole("button", { name: "Create account", exact: true })
      .click();
    await page.getByRole("heading", { name: "Create your account" }).waitFor();
    assert.ok(await page.getByRole("checkbox").isVisible());
    await page.getByRole("button", { name: "Back to sign in" }).click();
    await page.getByRole("button", { name: "Forgot password?" }).click();
    await page.getByRole("heading", { name: "Reset your password" }).waitFor();
    assert.equal(workspaceRequests, 0);
    assert.deepEqual(failures, []);
    results.push({ device, ...metrics, workspaceRequests });
    await context.close();
  }

  // Intercept the provider and workspace API so this browser regression never
  // touches a real account or transmits the fixture session token.
  const recoveryContext = await browser.newContext({
    ...devices["iPhone 13"],
    serviceWorkers: "block",
  });
  const recovery = await recoveryContext.newPage();
  const fixtureUser = { id: "fixture", aud: "authenticated" };
  const token = [
    "eyJhbGciOiJIUzI1NiJ9",
    Buffer.from(
      JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }),
    ).toString("base64url"),
    "fixture",
  ].join(".");
  let passwordUpdates = 0;
  let restoredWorkspaces = 0;
  await recovery.route("**/auth/v1/user", (route) => {
    if (route.request().method() === "PUT") passwordUpdates++;
    return route.fulfill({ json: fixtureUser });
  });
  await recovery.route("**/api/game", (route) => {
    restoredWorkspaces++;
    assert.equal(route.request().headers().authorization, "Bearer " + token);
    return route.fulfill({
      status: 503,
      json: { error: "Fixture workspace response" },
    });
  });
  const reset = new URL("/profile", origin);
  reset.hash = new URLSearchParams({
    access_token: token,
    refresh_token: "fixture",
    expires_in: "3600",
    token_type: "bearer",
    type: "recovery",
  }).toString();
  await recovery.goto(reset.href);
  await recovery
    .getByRole("heading", { name: "Set your new password" })
    .waitFor();
  assert.equal(
    restoredWorkspaces,
    0,
    "Recovery must stay on the password form",
  );
  await recovery
    .getByLabel("New password", { exact: true })
    .fill("new-fixture-password");
  await recovery
    .getByRole("button", { name: "Set new password", exact: true })
    .click();
  await recovery
    .getByRole("alert")
    .getByText("Fixture workspace response")
    .waitFor();
  assert.equal(passwordUpdates, 1);
  assert.equal(restoredWorkspaces, 1);
  await recoveryContext.close();
  console.log(
    "Recovery callback kept the browser on password reset until saving.",
  );
} finally {
  await browser.close();
  await writeFile(
    output + "/measurements.json",
    JSON.stringify(results, null, 2),
  );
  console.log(JSON.stringify(results));
}
