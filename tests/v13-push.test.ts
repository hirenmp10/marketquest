import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { createECDH, randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { generateVAPIDKeys } from "web-push";
import type { Tx, Value } from "../lib/db";
import { pushEndpoint } from "../lib/push-policy";
import {
  registerPush,
  sendScheduledPush,
  setPushPreferences,
  testPush,
} from "../lib/push";

const pg = new PGlite();
vi.mock("../lib/db", async (original) => ({
  ...(await original<typeof import("../lib/db")>()),
  mode: () => "hosted",
  transaction: (work: (tx: Tx) => Promise<unknown>) =>
    pg.transaction((handle) => {
      function query(sql: string, args: Value[] = []) {
        let index = 0;
        return handle.query(
          sql.replace(/\?/g, () => "$" + ++index),
          args,
        );
      }
      return work({
        rows: async <T>(sql: string, args?: Value[]) =>
          (await query(sql, args)).rows as T[],
        run: async (sql, args) => {
          await query(sql, args);
        },
      });
    }),
}));
const { transaction } = await import("../lib/db");

const today = new Date("2026-12-06T13:12:00Z");
const adult = { marketquest_adult_verified_at: "2026-11-26T00:00:00Z" };
const prefs = {
  zone: "Asia/Kolkata",
  reminder: "18:00",
  quietFrom: "21:00",
  quietUntil: "08:00",
};
const keys = generateVAPIDKeys();
beforeAll(async () => {
  await pg.exec(
    "CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY,raw_app_meta_data jsonb,email_confirmed_at timestamptz,banned_until timestamptz)",
  );
  for (const file of [
    "001_core.sql",
    "003_learning.sql",
    "005_daily.sql",
    "20261208060117_mobile_push_and_private_community.sql",
  ])
    await pg.exec(readFileSync("supabase/migrations/" + file, "utf8"));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
afterAll(() => pg.close());

function config() {
  vi.stubEnv("WEB_PUSH_ENABLED", "true");
  vi.stubEnv("WEB_PUSH_PUBLIC_KEY", keys.publicKey);
  vi.stubEnv("WEB_PUSH_PRIVATE_KEY", keys.privateKey);
  vi.stubEnv("WEB_PUSH_STORAGE_KEY", randomBytes(32).toString("base64url"));
  vi.stubEnv("WEB_PUSH_SUBJECT", "mailto:testing@example.test");
  vi.setSystemTime(today);
}
async function learner(metadata: object, overload?: Partial<typeof prefs>) {
  const id = randomUUID();
  await pg.query(
    "INSERT INTO auth.users(id,raw_app_meta_data,email_confirmed_at) VALUES($1,$2,$3)",
    [id, metadata, today],
  );
  await pg.query(
    "INSERT INTO profiles(id,adult,preferences,created) VALUES($1,1,$2,$3)",
    [id, JSON.stringify({ ...prefs, ...overload }), today.toISOString()],
  );
  await pg.query(
    "INSERT INTO daily_sessions(owner,day,plan) VALUES($1,'2026-12-06','{}')",
    [id],
  );
  return id;
}
function subscription(part: string) {
  const curve = createECDH("prime256v1");
  return {
    endpoint: "https://fcm.googleapis.com/fcm/send/" + part,
    keys: {
      p256dh: curve.generateKeys().toString("base64url"),
      auth: randomBytes(16).toString("base64url"),
    },
  };
}
const enable = (id: string) =>
  transaction((tx) =>
    setPushPreferences(tx, id, { enabled: true, categories: ["mission"] }),
  );
const connect = (id: string, input: ReturnType<typeof subscription>) =>
  transaction((tx) => registerPush(tx, id, { subscription: input }));

it("commits a first connection and its explicit opt-in together while renewal preserves consent", async () => {
  config();
  const owner = await learner(adult);
  const other = await learner(adult);
  const unverified = await learner({});
  const device = subscription("first-connect");
  const preferences = async (id: string) => {
    const { rows } = await pg.query<{ preferences: string }>(
      "SELECT preferences FROM profiles WHERE id=$1",
      [id],
    );
    return JSON.parse(rows[0].preferences);
  };
  const firstConnect = (id: string) =>
    transaction((tx) =>
      registerPush(tx, id, {
        subscription: device,
        categories: ["mission", "revision"],
      }),
    );
  try {
    await expect(connect(owner, device)).rejects.toMatchObject({ status: 403 });
    await expect(firstConnect(unverified)).rejects.toMatchObject({
      status: 403,
    });
    await firstConnect(owner);
    await connect(owner, device);
    expect(await preferences(owner)).toEqual({
      ...prefs,
      push: { enabled: true, categories: ["mission", "revision"] },
    });
    expect(
      (await pg.query("SELECT 1 FROM push_devices WHERE owner=$1", [owner]))
        .rows,
    ).toHaveLength(1);
    await expect(firstConnect(other)).rejects.toMatchObject({ status: 409 });
    expect(await preferences(other)).toEqual(prefs);
    expect(await preferences(unverified)).toEqual(prefs);
  } finally {
    await pg.query("DELETE FROM profiles WHERE id IN ($1,$2,$3)", [
      owner,
      other,
      unverified,
    ]);
  }
});

it("allows only the explicitly supported HTTPS push destinations", () => {
  for (const endpoint of [
    "https://fcm.googleapis.com/fcm/send/a:b",
    "https://updates.push.services.mozilla.com/wpush/v2/abc",
    "https://web.push.apple.com/abc",
  ])
    expect(pushEndpoint(endpoint)).toBeTruthy();
  for (const endpoint of [
    "http://fcm.googleapis.com/fcm/send/abc",
    "https://127.0.0.1/fcm/send/abc",
    "https://fcm.googleapis.com.example.test/fcm/send/abc",
    "https://fcm.googleapis.com@127.0.0.1/fcm/send/abc",
    "https://fcm.googleapis.com:444/fcm/send/abc",
    "https://fcm.googleapis.com/fcm/send/abc?redirect=example.test",
    "https://fcm.googleapis.com/computeMetadata/v1",
    "https://fcm.googleapis.com/fcm/send/%2e%2e",
  ])
    expect(pushEndpoint(endpoint)).toBeNull();
});

it("encrypts device credentials, keeps ownership, honors quiet hours and sends once per device on scheduler retry", async () => {
  config();
  const [active, quiet, unverified] = await Promise.all([
    learner(adult),
    learner(adult, { quietFrom: "18:00", quietUntil: "08:00" }),
    learner({}),
  ]);
  await Promise.all([enable(active), enable(quiet)]);
  await expect(enable(unverified)).rejects.toMatchObject({ status: 403 });
  const first = subscription("one"),
    second = subscription("two");
  await connect(active, first);
  await connect(active, second);
  await expect(connect(quiet, first)).rejects.toMatchObject({ status: 409 });
  await connect(quiet, subscription("quiet"));
  const data = await pg.query<{ envelope: string }>(
    "SELECT envelope FROM push_devices",
  );
  expect(data.rows).toHaveLength(3);
  expect(JSON.stringify(data.rows)).not.toContain(first.keys.auth);
  expect(JSON.stringify(data.rows)).not.toContain(first.endpoint);

  const attempts: { endpoint: string; init: RequestInit }[] = [];
  vi.stubGlobal("fetch", async (endpoint: string, init: RequestInit) => {
    attempts.push({ endpoint, init });
    return new Response(null, { status: 201 });
  });
  expect(await sendScheduledPush(today)).toEqual({
    pushAccepted: 2,
    pushUnconfirmed: 0,
  });
  expect(await sendScheduledPush(today)).toEqual({
    pushAccepted: 0,
    pushUnconfirmed: 0,
  });
  expect(attempts).toHaveLength(2);
  expect(
    attempts.every(
      ({ init }) => init.redirect === "error" && String(init.body).length > 0,
    ),
  ).toBe(true);
  await pg.query("UPDATE auth.users SET raw_app_meta_data='{}' WHERE id=$1", [
    active,
  ]);
  await sendScheduledPush(today);
  expect(
    (await pg.query("SELECT 1 FROM push_devices WHERE owner=$1", [active]))
      .rows,
  ).toHaveLength(0);
  await transaction((tx) =>
    setPushPreferences(tx, quiet, { enabled: false, categories: [] }),
  );
  expect(
    (await pg.query("SELECT 1 FROM push_devices WHERE owner=$1", [quiet])).rows,
  ).toHaveLength(0);
});

it("cleans up an expired device without sending outside opted-in categories", async () => {
  config();
  const owner = await learner(adult);
  await enable(owner);
  await connect(owner, subscription("expired"));
  await transaction((tx) =>
    setPushPreferences(tx, owner, { enabled: true, categories: ["revision"] }),
  );
  const deliver = vi.fn(() =>
    Promise.resolve(new Response(null, { status: 410 })),
  );
  vi.stubGlobal("fetch", deliver);
  expect((await sendScheduledPush(today)).pushAccepted).toBe(0);
  expect(deliver).not.toHaveBeenCalled();
  await enable(owner);
  expect((await sendScheduledPush(today)).pushUnconfirmed).toBe(1);
  expect(
    (await pg.query("SELECT 1 FROM push_devices WHERE owner=$1", [owner])).rows,
  ).toHaveLength(0);
});

it("queues a closed-app test and rechecks consent before handing it to the push service", async () => {
  config();
  const id = await learner(adult);
  await enable(id);
  const device = subscription("background");
  await connect(id, device);
  const deliver = vi.fn(() =>
    Promise.resolve(new Response(null, { status: 201 })),
  );
  vi.stubGlobal("fetch", deliver);
  const later = vi.fn<(send: () => Promise<boolean>) => void>();
  expect(await testPush(id, device.endpoint, later)).toEqual({
    scheduled: true,
  });
  expect(deliver).not.toHaveBeenCalled();
  expect(await later.mock.calls[0][0]()).toBe(true);
  expect(deliver).toHaveBeenCalledTimes(1);
  await testPush(id, device.endpoint, later);
  await transaction((tx) =>
    setPushPreferences(tx, id, { enabled: false, categories: [] }),
  );
  expect(await later.mock.calls[1][0]()).toBe(false);
  expect(deliver).toHaveBeenCalledTimes(1);
});

it("displays push payloads and opens only the accepted same-origin worker destinations", async () => {
  const handlers: Record<string, (event: unknown) => void> = {};
  const notify = vi.fn();
  const openWindow = vi.fn();
  const self = {
    location: { origin: "https://marketquest.example.test" },
    addEventListener: (name: string, handler: (event: unknown) => void) => {
      handlers[name] = handler;
    },
    registration: { showNotification: notify },
    clients: { matchAll: async () => [], openWindow },
  };
  runInNewContext(readFileSync("public/sw.js", "utf8"), { self, URL });
  const waitUntil = vi.fn();
  handlers.push({
    data: {
      json: () => ({
        body: "Mission ready",
        path: "/quests",
        tag: "mq-2026-12-06",
      }),
    },
    waitUntil,
  });
  expect(notify).toHaveBeenCalledWith(
    "MarketQuest",
    expect.objectContaining({ data: { path: "/quests" } }),
  );
  handlers.push({
    data: {
      json: () => ({
        body: "Fake",
        path: "https://example.test",
        tag: "mq-test",
      }),
    },
    waitUntil,
  });
  expect(notify).toHaveBeenCalledTimes(1);
  const close = vi.fn();
  handlers.notificationclick({
    notification: { data: { path: "/quests" }, close },
    waitUntil,
  });
  await waitUntil.mock.calls.at(-1)?.[0];
  expect(openWindow).toHaveBeenCalledWith(
    "https://marketquest.example.test/quests",
  );
});
