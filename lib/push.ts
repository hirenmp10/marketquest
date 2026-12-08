import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import { generateRequestDetails } from "web-push";
import { z } from "zod";
import { DomainError, mode, transaction, type Tx } from "./db";
import {
  privatePushCopy,
  pushEndpoint,
  pushCategories,
  type PushCategory,
} from "./push-policy";
import { reminderWindow, type ReminderPreferences } from "./reminder-window";
import { verifiedAdult } from "./privacy";
import { rate } from "./identity";

const categories = Object.keys(pushCategories) as [
  PushCategory,
  ...PushCategory[],
];
const preferenceCategories = z.array(z.enum(categories)).max(categories.length);
export const pushPreferences = z.object({
  enabled: z.boolean(),
  categories: preferenceCategories,
});
const validKey = (size: number) =>
  z
    .string()
    .regex(/^[\w-]+$/)
    .max(88)
    .refine(
      (key) =>
        Buffer.from(key, "base64url").length === size &&
        Buffer.from(key, "base64url").toString("base64url") === key,
    );
export const pushSubscription = z.object({
  endpoint: z
    .string()
    .max(2048)
    .refine((value) => pushEndpoint(value) !== null),
  keys: z.object({
    p256dh: validKey(65).refine(
      (value) => Buffer.from(value, "base64url")[0] === 4,
    ),
    auth: validKey(16),
  }),
});
type Subscription = z.infer<typeof pushSubscription>;
type Device = { id: string; owner: string; envelope: string; renewed: string };
type Recipient = {
  preferences: string;
  adult: number;
  share: number;
  meta: Record<string, unknown>;
  banned_until: string | Date | null;
};
type Preferences = ReminderPreferences & {
  push?: z.infer<typeof pushPreferences>;
};
type Delivery = {
  device: Device;
  category: PushCategory | "test";
  slot: string;
  ttl: number;
};
type PushConfig = NonNullable<ReturnType<typeof configuration>>;

function configuration() {
  if (process.env.WEB_PUSH_ENABLED !== "true" || mode() !== "hosted")
    return null;
  const subject = process.env.WEB_PUSH_SUBJECT;
  const secret = validKey(32).safeParse(process.env.WEB_PUSH_STORAGE_KEY);
  const publicKey = validKey(65).safeParse(process.env.WEB_PUSH_PUBLIC_KEY);
  const privateKey = validKey(32).safeParse(process.env.WEB_PUSH_PRIVATE_KEY);
  if (
    !secret.success ||
    !publicKey.success ||
    !privateKey.success ||
    !/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/.test(subject ?? "")
  )
    return null;
  return {
    key: Buffer.from(secret.data, "base64url"),
    vapidDetails: {
      subject: subject!,
      publicKey: publicKey.data,
      privateKey: privateKey.data,
    },
  };
}
const deviceId = (endpoint: string) =>
  createHash("sha256").update(endpoint).digest("hex");
const deviceContext = (device: Pick<Device, "id" | "owner">) =>
  Buffer.from(device.id + "/" + device.owner);
function seal(
  input: Subscription,
  device: Pick<Device, "id" | "owner">,
  key: Buffer,
) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(deviceContext(device));
  const data = Buffer.concat([
    cipher.update(JSON.stringify(input)),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64url");
}
function open(device: Device, key: Buffer) {
  const sealed = Buffer.from(device.envelope, "base64url");
  const decipher = createDecipheriv("aes-256-gcm", key, sealed.subarray(0, 12));
  decipher.setAAD(deviceContext(device));
  decipher.setAuthTag(sealed.subarray(12, 28));
  const data = Buffer.concat([
    decipher.update(sealed.subarray(28)),
    decipher.final(),
  ]);
  return pushSubscription.parse(JSON.parse(data.toString()));
}
async function recipient(tx: Tx, owner: string, now: Date) {
  const [record] = await tx.rows<Recipient>(
    "SELECT p.preferences,p.adult,p.share,u.raw_app_meta_data AS meta,u.banned_until FROM profiles p JOIN auth.users u ON u.id::text=p.id WHERE p.id=? AND u.email_confirmed_at IS NOT NULL",
    [owner],
  );
  if (
    !record ||
    !record.adult ||
    !verifiedAdult(record.meta ?? {}, now.getTime()) ||
    (record.banned_until && new Date(record.banned_until) > now)
  )
    return null;
  return { ...record, prefs: JSON.parse(record.preferences) as Preferences };
}
export async function pushInfo(tx: Tx, owner: string) {
  const config = configuration();
  const record = config && (await recipient(tx, owner, new Date()));
  if (!config || !record) return { key: null, devices: 0 };
  const [count] = await tx.rows<{ n: number }>(
    "SELECT COUNT(*) AS n FROM push_devices WHERE owner=?",
    [owner],
  );
  return { key: config.vapidDetails.publicKey, devices: count.n };
}
async function savePushPreferences(
  tx: Tx,
  owner: string,
  previous: Preferences,
  prefs: z.infer<typeof pushPreferences>,
) {
  await tx.run("UPDATE profiles SET preferences=? WHERE id=?", [
    JSON.stringify({
      ...previous,
      push: { ...prefs, categories: [...new Set(prefs.categories)] },
    }),
    owner,
  ]);
}
export async function setPushPreferences(tx: Tx, owner: string, data: unknown) {
  const prefs = pushPreferences.parse(data);
  const [record] = await tx.rows<{ preferences: string }>(
    "SELECT preferences FROM profiles WHERE id=?",
    [owner],
  );
  if (
    prefs.enabled &&
    (!configuration() || !(await recipient(tx, owner, new Date())))
  )
    throw new DomainError(
      "Device notifications require an eligible, verified adult account.",
      403,
    );
  if (prefs.enabled && !prefs.categories.length)
    throw new DomainError("Choose at least one notification category.");
  await savePushPreferences(tx, owner, JSON.parse(record.preferences), prefs);
  if (!prefs.enabled)
    await tx.run("DELETE FROM push_devices WHERE owner=?", [owner]);
}
export async function registerPush(tx: Tx, owner: string, input: unknown) {
  const config = configuration();
  const record = config && (await recipient(tx, owner, new Date()));
  if (!config || !record)
    throw new DomainError(
      "Device notifications require an eligible, verified adult account.",
      403,
    );
  const {
    subscription,
    previous,
    categories: selected,
  } = z
    .object({
      subscription: pushSubscription,
      previous: z.string().max(2048).optional(),
      categories: preferenceCategories.min(1).optional(),
    })
    .parse(input);
  if (!selected && !record.prefs.push?.enabled)
    throw new DomainError(
      "Enable device notifications before connecting a device.",
      403,
    );
  const id = deviceId(subscription.endpoint);
  const [occupied] = await tx.rows<{ owner: string }>(
    "SELECT owner FROM push_devices WHERE id=?",
    [id],
  );
  if (occupied && occupied.owner !== owner)
    throw new DomainError(
      "This browser is connected to another account. Reset its push connection first.",
      409,
    );
  if (previous && deviceId(previous) !== id)
    await removePush(tx, owner, previous);
  if (!occupied) {
    const [count] = await tx.rows<{ n: number }>(
      "SELECT COUNT(*) AS n FROM push_devices WHERE owner=?",
      [owner],
    );
    if (count.n >= 4)
      throw new DomainError(
        "This account already has four devices. Disconnect one or turn off all devices first.",
        409,
      );
  }
  await tx.run(
    "INSERT INTO push_devices(id,owner,envelope,renewed) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET envelope=excluded.envelope,renewed=excluded.renewed WHERE push_devices.owner=excluded.owner",
    [
      id,
      owner,
      seal(subscription, { id, owner }, config.key),
      new Date().toISOString(),
    ],
  );
  // An explicit Connect action saves consent and the device in the same transaction.
  // Renewal requests omit categories and keep the existing opt-in and preferences.
  if (selected)
    await savePushPreferences(tx, owner, record.prefs, {
      enabled: true,
      categories: selected,
    });
}
export async function removePush(tx: Tx, owner: string, data: unknown) {
  const endpoint = z.string().max(2048).parse(data);
  await tx.run("DELETE FROM push_devices WHERE id=? AND owner=?", [
    deviceId(endpoint),
    owner,
  ]);
}

async function notificationFor(
  tx: Tx,
  record: NonNullable<Awaited<ReturnType<typeof recipient>>>,
  owner: string,
  day: string,
): Promise<PushCategory | null> {
  const on = new Set(record.prefs.push?.categories);
  const events = await tx.rows<{ kind: PushCategory }>(
    "SELECT kind FROM notices WHERE owner=? AND day=? AND kind IN ('invitation','cooperative') ORDER BY kind DESC",
    [owner, day],
  );
  const event = events.find(({ kind }) => on.has(kind));
  if (event && record.share) return event.kind;
  if (
    on.has("achievement") &&
    (
      await tx.rows(
        "SELECT 1 FROM xp WHERE owner=? AND created=? AND event LIKE 'world/%' LIMIT 1",
        [owner, day],
      )
    ).length
  )
    return "achievement";
  if (on.has("weekly") && new Date(day + "T12:00:00Z").getUTCDay() === 0)
    return "weekly";
  if (
    on.has("revision") &&
    (
      await tx.rows(
        "SELECT 1 FROM mastery WHERE owner=? AND review<=? LIMIT 1",
        [owner, day],
      )
    ).length
  )
    return "revision";
  if (
    on.has("mission") &&
    (
      await tx.rows(
        "SELECT 1 FROM daily_sessions WHERE owner=? AND day=? AND result IS NULL",
        [owner, day],
      )
    ).length
  )
    return "mission";
  return null;
}
async function claim(tx: Tx, device: Device, slot: string, now: Date) {
  const rows = await tx.rows(
    "INSERT INTO push_deliveries VALUES(?,?,?) ON CONFLICT DO NOTHING RETURNING slot",
    [device.id, slot, now.toISOString()],
  );
  if (rows.length)
    await tx.run("UPDATE push_devices SET last_attempted=? WHERE id=?", [
      now.toISOString(),
      device.id,
    ]);
  return rows.length > 0;
}
function quietTTL(prefs: Preferences, now: Date) {
  // Short TTL prevents a deferred packet arriving deep into quiet hours.
  for (let n = 1; n < 15; n++)
    if (reminderWindow(prefs, new Date(now.getTime() + n * 60000)).quiet)
      return Math.max(0, (n - 1) * 60);
  return 840;
}
async function dispatch(config: PushConfig, item: Delivery) {
  const current = await transaction(async (tx) => {
    const record = await recipient(tx, item.device.owner, new Date());
    if (
      !record?.prefs.push?.enabled ||
      (item.category !== "test" &&
        !record.prefs.push.categories.includes(item.category)) ||
      ((item.category === "invitation" || item.category === "cooperative") &&
        !record.share)
    )
      return null;
    const [device] = await tx.rows<Device>(
      "SELECT * FROM push_devices WHERE id=? AND owner=?",
      [item.device.id, item.device.owner],
    );
    return device;
  });
  if (!current) return false;
  try {
    const subscription = open(current, config.key);
    const copy =
      item.category === "test"
        ? privatePushCopy
        : pushCategories[item.category];
    const packet = generateRequestDetails(
      subscription,
      JSON.stringify({
        body: copy.body,
        path: copy.path,
        tag: "mq-" + item.slot,
      }),
      { vapidDetails: config.vapidDetails, TTL: item.ttl, urgency: "normal" },
    );
    const response = await fetch(subscription.endpoint, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(4500),
      headers: packet.headers as Record<string, string>,
      body: new Uint8Array(packet.body!),
    });
    await response.body?.cancel();
    if (response.status === 404 || response.status === 410)
      await transaction((tx) =>
        tx.run("DELETE FROM push_devices WHERE id=? AND envelope=?", [
          current.id,
          current.envelope,
        ]),
      );
    return response.ok;
  } catch {
    // Never log endpoint, subscription keys, or upstream bodies.
    return false;
  }
}
export async function testPush(
  owner: string,
  data: unknown,
  defer?: (send: () => Promise<boolean>) => void,
) {
  const config = configuration();
  if (!config)
    throw new DomainError("Device notifications are unavailable.", 503);
  const endpoint = z.string().max(2048).parse(data);
  const now = new Date();
  const item = await transaction(async (tx): Promise<Delivery> => {
    const record = await recipient(tx, owner, now);
    const [device] = await tx.rows<Device>(
      "SELECT * FROM push_devices WHERE id=? AND owner=?",
      [deviceId(endpoint), owner],
    );
    if (!device || !record?.prefs.push?.enabled)
      throw new DomainError("Connect this device before testing.", 403);
    await rate(tx, "push-test/" + owner, 2, 15 * 60000);
    return { device, slot: "test", category: "test", ttl: defer ? 120 : 0 };
  });
  if (defer) {
    defer(() => dispatch(config, item));
    return { scheduled: true };
  }
  if (!(await dispatch(config, item)))
    throw new DomainError(
      "The push service did not accept the test. Reconnect this device and try again.",
      502,
    );
  return { accepted: true };
}
export async function sendScheduledPush(now: Date) {
  const config = configuration();
  if (!config) return {};
  const deliveries = await transaction(async (tx) => {
    await tx.run("DELETE FROM push_devices WHERE renewed<?", [
      new Date(now.getTime() - 60 * 86400000).toISOString(),
    ]);
    await tx.run("DELETE FROM push_deliveries WHERE created<?", [
      new Date(now.getTime() - 7 * 86400000).toISOString(),
    ]);
    const utcDay = now.toISOString().slice(0, 10);
    const [count] = await tx.rows<{ n: number }>(
      "SELECT COUNT(*) AS n FROM push_deliveries WHERE created>=? AND created<?",
      [utcDay + "T00:00:00.000Z", utcDay + "T24:00:00.000Z"],
    );
    const remaining = Math.max(0, 20 - count.n);
    if (!remaining) return [];
    const devices = await tx.rows<Device>(
      "SELECT * FROM push_devices ORDER BY last_attempted,id LIMIT 160",
    );
    const selected: Delivery[] = [];
    const lookup = new Map<
      string,
      { category: PushCategory | null; slot: string; ttl: number }
    >();
    for (const device of devices) {
      let target = lookup.get(device.owner);
      if (!target) {
        const record = await recipient(tx, device.owner, now);
        if (!record?.prefs.push?.enabled) {
          await tx.run("DELETE FROM push_devices WHERE owner=?", [
            device.owner,
          ]);
          continue;
        }
        const window = reminderWindow({ ...record.prefs, remind: "on" }, now);
        target = {
          category: window.due
            ? await notificationFor(tx, record, device.owner, window.day)
            : null,
          slot: window.day,
          ttl: window.due ? quietTTL(record.prefs, now) : 0,
        };
        lookup.set(device.owner, target);
      }
      if (target.category && (await claim(tx, device, target.slot, now))) {
        selected.push({
          device,
          slot: target.slot,
          ttl: target.ttl,
          category: target.category,
        });
        if (selected.length === remaining) break;
      }
    }
    return selected;
  });
  let pushAccepted = 0;
  for (let index = 0; index < deliveries.length; index += 5)
    pushAccepted += (
      await Promise.all(
        deliveries
          .slice(index, index + 5)
          .map((item) => dispatch(config, item)),
      )
    ).filter(Boolean).length;
  return { pushAccepted, pushUnconfirmed: deliveries.length - pushAccepted };
}
