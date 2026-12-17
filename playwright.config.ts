import { randomBytes } from "node:crypto";
import { defineConfig } from "@playwright/test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 40000,
  use: {
    baseURL: "http://127.0.0.1:3191",
    viewport: { width: 1440, height: 950 },
    launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined },
    trace: "retain-on-failure",
  },
  webServer: {
    command: "npm run start -- -H 127.0.0.1 -p 3191",
    url: "http://127.0.0.1:3191",
    reuseExistingServer: false,
    env: {
      APP_MODE: "local",
      MQ_V4_SECRET: randomBytes(32).toString("hex"),
      MQ_V4_EPOCH: "28000000",
      MQ_DATA_DIR: mkdtempSync(join(tmpdir(), "mq-browser-")),
      CRON_SECRET: "local-test-scheduler",
    },
  },
});
