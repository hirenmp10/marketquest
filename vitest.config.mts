import { defineConfig } from "vitest/config";
export default defineConfig({
  test: { env:{MQ_V4_SECRET:"controlled-local-test-fixture-only-0000",MQ_V4_EPOCH:"28000000"}, include: ["tests/**/*.test.ts"], testTimeout: 25000 },
});
