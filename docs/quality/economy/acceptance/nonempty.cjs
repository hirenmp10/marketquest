const path = require("node:path"),
  fs = require("node:fs"),
  assert = require("node:assert/strict"),
  ts = require(path.resolve("node_modules/typescript"));
require.extensions[".ts"] = (mod, file) =>
  mod._compile(
    ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: {
        target: ts.ScriptTarget.ES2023,
        module: ts.ModuleKind.CommonJS,
      },
    }).outputText,
    file,
  );
const { guide } = require(path.resolve("lib/user-guide.ts")),
  { chromium } = require(path.resolve("node_modules/playwright")),
  { spawn } = require("node:child_process");
const key = require("crypto").randomBytes(32).toString("hex"),
  servers = [],
  urls = [3198, 3199].map((port) => "http://127.0.0.1:" + port);
let browser;
(async () => {
  for (const url of urls)
    servers.push(
      spawn(
        process.execPath,
        [
          "node_modules/next/dist/bin/next",
          "start",
          "-H",
          "127.0.0.1",
          "-p",
          url.slice(-4),
        ],
        {
          env: {
            ...process.env,
            APP_MODE: "local",
            MQ_DATA_DIR: fs.mkdtempSync("/tmp/mq-recheck-"),
            MARKET_MODEL_KEY: key,
            MARKET_MODEL_START: "28000000",
            CRON_SECRET: "fixture-only",
          },
          stdio: "ignore",
        },
      ),
    );
  browser = await chromium.launch({
    executablePath: "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  for (const url of urls)
    for (let i = 0; i < 35; i++) {
      if ((await fetch(url).catch(() => null))?.ok) break;
      await new Promise((r) => setTimeout(r, 300));
    }
  const contexts = await Promise.all(
    Array.from({ length: 8 }, () =>
      browser.newContext({ viewport: { width: 390, height: 844 } }),
    ),
  );
  async function read() {
    return Promise.all(
      contexts.map(async (c, i) => {
        const r = await c.request.post(urls[i % 2] + "/api/game", {
          data: { op: "state" },
        });
        assert.equal(r.status(), 200);
        const s = await r.json();
        assert(!JSON.stringify(s).includes(key));
        assert.equal(s.state.marketVersion, 4);
        return s.state;
      }),
    );
  }
  let all = await read();
  if (new Set(all.map((s) => s.tick)).size > 1) all = await read();
  for (const s of all) assert.deepEqual(s.market, all[0].market);
  console.log("8 matching clients across 2 processes, no secret in JSON");
  const order = await contexts[0].request.post(urls[0] + "/api/game", {
    data: {
      op: "order",
      data: {
        symbol: "PRSM",
        kind: "market",
        qty: 2,
        side: "buy",
        cap: 0,
        tick: all[0].tick,
        requestId: require("crypto").randomUUID(),
      },
    },
  });
  assert.equal(order.status(), 200);
  const traded = (await order.json()).state;
  assert.equal(traded.wallet.holdings[0].qty, 2);
  const p = await contexts[0].newPage();
  await p.goto(urls[0] + "/help");
  const f = p.getByLabel("Search the guide");
  await f.waitFor();
  let entries = 0;
  for (const section of guide)
    for (const [title, body] of section.entries) {
      await f.fill(title);
      const d = p
        .locator(".guide-section details")
        .filter({ has: p.getByText(title, { exact: true }) })
        .first();
      await d.locator("p").first().waitFor({ timeout: 3000 });
      assert.equal(
        (await d.locator("p").first().innerText()).trim(),
        body.trim(),
      );
      entries++;
    }
  console.log("search and read", entries, "entries");
  for (const route of ["market", "portfolio"]) {
    await p.goto(urls[0] + "/" + route);
    await p
      .getByRole("heading", {
        name: route === "market" ? "Market simulator" : "Virtual portfolio",
        exact: true,
      })
      .waitFor();
    const body = await p.locator("body").innerText();
    if (route === "portfolio") {
      assert(body.includes("Prism Circuitry"));
      assert(body.includes("Order history"));
      assert(body.includes("filled"));
    }
    console.log(
      route,
      body
        .split("\n")
        .filter((t) => /fictional|simulat|virtual/i.test(t))
        .slice(0, 10),
    );
  }
})()
  .catch((e) => {
    console.error(e.message.slice(0, 250));
    process.exitCode = 1;
  })
  .finally(async () => {
    await browser?.close();
    servers.forEach((s) => s.kill());
  });
