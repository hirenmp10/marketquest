import { test, expect } from "@playwright/test";
import { createServer } from "node:https";
import { request } from "node:http";
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createHash, randomBytes, X509Certificate } from "node:crypto";
import type { AddressInfo } from "node:net";

const hostname = "marketquest-preview.localhost";
const key = randomBytes(32).toString("hex");
let origin: string;
let next: ChildProcess;
let tls: ReturnType<typeof createServer>;

const dir = mkdtempSync(join(tmpdir(), "mq-preview-test-"));
const cert = join(dir, "cert.pem"),
  privateKey = join(dir, "key.pem");
execFileSync(
  "openssl",
  [
    "req",
    "-x509",
    "-newkey",
    "rsa:2048",
    "-nodes",
    "-days",
    "1",
    "-subj",
    "/CN=" + hostname,
    "-addext",
    "subjectAltName=DNS:" + hostname,
    "-keyout",
    privateKey,
    "-out",
    cert,
  ],
  { stdio: "ignore" },
);
const spki = new X509Certificate(readFileSync(cert)).publicKey.export({
  type: "spki",
  format: "der",
});
const certificatePin = createHash("sha256").update(spki).digest("base64");
test.use({
  launchOptions: {
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ["--ignore-certificate-errors-spki-list=" + certificatePin],
  },
});
test.beforeAll(async () => {
  tls = createServer(
    { cert: readFileSync(cert), key: readFileSync(privateKey) },
    (incoming, outgoing) => {
      // Model a TLS portal that replaces the Host with its backend address.
      const backend = request(
        {
          hostname: "127.0.0.1",
          port: 3192,
          path: incoming.url,
          method: incoming.method,
          headers: { ...incoming.headers, host: "127.0.0.1:3192" },
        },
        (response) => {
          outgoing.writeHead(response.statusCode!, response.headers);
          response.pipe(outgoing);
        },
      );
      backend.on("error", () => {
        outgoing.writeHead(502);
        outgoing.end();
      });
      incoming.pipe(backend);
    },
  );
  await new Promise<void>((resolve) => tls.listen(0, "127.0.0.1", resolve));
  origin = "https://" + hostname + ":" + (tls.address() as AddressInfo).port;
  next = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      "3192",
    ],
    {
      env: {
        ...process.env,
        APP_MODE: "preview", MQ_V4_SECRET: randomBytes(32).toString("hex"), MQ_V4_EPOCH: "28000000",
        APP_ORIGIN: origin,
        MQ_DATA_DIR: dir,
        MQ_PREVIEW_KEY_SHA256: createHash("sha256").update(key).digest("hex"),
        MQ_PREVIEW_BACKEND_HOSTS: "127.0.0.1:3192",
      },
      stdio: "ignore",
    },
  );
  await expect
    .poll(
      async () =>
        (await fetch("http://127.0.0.1:3192/").catch(() => null))?.status,
    )
    .toBe(200);
});
test.afterAll(async () => {
  next?.kill();
  if (tls) {
    tls.closeAllConnections();
    await new Promise<void>((resolve) => tls.close(() => resolve()));
  }
});

test("HTTPS preview loads assets, authenticates, trades and resumes learning progress", async ({
  page,
}, info) => {
  const errors: string[] = [],
    assets = new Set<string>();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (e) => {
    if (e.type() === "error" && !e.text().includes("401"))
      errors.push(e.text());
  });
  page.on("requestfailed", (r) => {
    if (r.failure()?.errorText !== "net::ERR_ABORTED") errors.push(r.url());
  });
  page.on("response", (r) => {
    const kind = r.request().resourceType();
    if (["script", "stylesheet", "font"].includes(kind)) {
      assets.add(kind);
      if (
        new URL(r.url()).origin !== origin ||
        !r.ok() ||
        !/javascript|text\/css|font\/woff2/.test(
          r.headers()["content-type"] || "",
        )
      )
        errors.push(r.url());
    }
  });
  await page.goto(origin);
  await page.getByLabel("Workspace preview key").fill(key);
  await page.getByRole("button", { name: "Open adventure" }).click();
  await expect(
    page.getByRole("heading", { name: "Adventure dashboard." }),
  ).toBeVisible();
  await expect(page.getByText(/₹1,00,000/).first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => true));
  expect(
    await page.locator(".rail").evaluate((el) => getComputedStyle(el).position),
  ).toBe("fixed");
  await page.screenshot({ path: info.outputPath("preview-dashboard.png") });
  const cookie = (await page.context().cookies()).find(
    (c) => c.name === "mq_session",
  );
  expect(cookie).toMatchObject({
    secure: true,
    httpOnly: true,
    sameSite: "Strict",
  });
  await page.getByRole("navigation", { name: "Workspace navigation" }).getByRole("link", { name: "Learn", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Learning atlas" }),
  ).toBeVisible();
  await page.screenshot({ path: info.outputPath("preview-academy.png") });
  await page.goto(origin);
  await page.getByRole("button", { name: "Start learning" }).click();
  const dialog = page.getByRole("dialog");
  for (let i = 0; i < 3; i++) {
    await dialog.locator(".answers button").nth(i).click();
    await dialog.getByRole("button", { name: "Check answer" }).click();
    await expect(dialog.getByRole("status")).toBeVisible();
    if (await dialog.getByText(/Lesson complete/).count()) break;
  }
  await expect(dialog.getByText(/Lesson complete · \+40 XP/)).toBeVisible();
  await page.goto(origin + "/market");
  for (const side of ["buy", "sell"]) {
    if (side === "sell")
      await page.getByRole("button", { name: "Sell", exact: true }).click();
    await page
      .getByRole("button", { name: "Review " + side + " order" })
      .click();
    await page.getByRole("button", { name: "Confirm order" }).click();
    await expect(page.getByText(/Virtual order recorded/)).toBeVisible();
    await page.getByRole("link", { name: "Portfolio & orders" }).click();
    await expect(page.getByRole("cell", { name: "filled" })).toHaveCount(
      side === "buy" ? 1 : 2,
    );
    if (side === "buy") {
      await expect(page.getByText(/· 1 shares/)).toBeVisible();
      await page.screenshot({ path: info.outputPath("preview-portfolio.png") });
      await page.getByRole("link", { name: "Exchange", exact: true }).click();
    }
  }
  await page.goto(origin + "/portfolio");
  await expect(page.getByText(/Your wallet is all virtual cash/)).toBeVisible();
  await page.goto(origin + "/lab");
  await page.getByRole("button", { name: "Compound interest" }).click();
  await expect(page.locator(".calc-answer")).toContainText("11,910.16");
  await page.reload();
  const restored = await page.evaluate(
    async () =>
      (
        await (
          await fetch("/api/game", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ op: "state" }),
          })
        ).json()
      ).state,
  );
  expect(restored.xp).toBeGreaterThanOrEqual(40);
  expect([...assets].sort()).toEqual(["font", "script", "stylesheet"]);
  expect(errors).toEqual([]);
});

test("shows a retry after a gateway HTML error and recovers", async ({
  page,
}) => {
  await page.route(
    "**/api/game",
    (route) =>
      route.fulfill({
        status: 503,
        contentType: "text/html",
        body: "Unavailable",
      }),
    { times: 1 },
  );
  await page.goto(origin);
  await expect(page.getByText(/HTTP 503/)).toBeVisible();
  await page.getByRole("button", { name: "Retry connection" }).click();
  await page.getByLabel("Workspace preview key").fill("invalid-key");
  await page.getByRole("button", { name: "Open adventure" }).click();
  await expect(page.getByText(/key was not accepted/)).toBeVisible();
  await expect(page.getByLabel("Workspace preview key")).toHaveValue("");
});

test("enforces the build's frame policy and isolates an embedded preview session", async ({
  page,
  context,
}) => {
  const allowedParent = "https://chatgpt.com";
  // The synthetic public parent embeds a loopback TLS fixture. Chromium requires
  // test permission for this local-network hop. The real portal uses HTTPS publicly.
  await context.grantPermissions(["local-network-access"], {
    origin: allowedParent,
  });
  // Only this synthetic parent document is supplied by the test.
  await page.route(allowedParent + "/mq-frame-test", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<iframe src="' + origin + '"></iframe>',
    }),
  );
  const csp =
    (await fetch("http://127.0.0.1:3192/")).headers.get(
      "content-security-policy",
    ) || "";
  await page.goto(allowedParent + "/mq-frame-test");
  const frame = page.frameLocator("iframe");
  if (csp.includes("frame-ancestors 'none'")) {
    await expect(frame.getByLabel("Workspace preview key")).toHaveCount(0);
    return;
  }
  expect(csp).toContain("frame-ancestors 'self' " + allowedParent);
  await frame.getByLabel("Workspace preview key").fill(key);
  await frame.getByRole("button", { name: "Open adventure" }).click();
  await expect(
    frame.getByRole("heading", { name: "Adventure dashboard." }),
  ).toBeVisible();
  const session = (await context.cookies()).find(
    (c) => c.name === "mq_session",
  );
  expect(session).toMatchObject({
    secure: true,
    httpOnly: true,
    sameSite: "None",
    partitionKey: allowedParent,
  });
  await page.reload();
  await expect(
    frame.getByRole("heading", { name: "Adventure dashboard." }),
  ).toBeVisible();
  await page.goto(origin);
  await expect(page.getByLabel("Workspace preview key")).toBeVisible();
});
