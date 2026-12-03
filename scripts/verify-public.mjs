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
} finally {
  await browser.close();
  await writeFile(
    output + "/measurements.json",
    JSON.stringify(results, null, 2),
  );
  console.log(JSON.stringify(results));
}
