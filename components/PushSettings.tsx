"use client";
import { useState } from "react";
import {
  pushCategories,
  defaultPushCategories,
  type PushCategory,
} from "@/lib/push-policy";
import { useGame, type Command } from "./shared";

export async function disconnectBrowserPush(cmd: Command) {
  if (!("serviceWorker" in navigator)) return;
  const device = await (
    await navigator.serviceWorker.getRegistration()
  )?.pushManager?.getSubscription();
  if (!device) return;
  // Unsubscribe locally as well as on the server, including when offline.
  await Promise.allSettled([
    device.unsubscribe(),
    cmd("pushDisconnect", device.endpoint),
  ]);
}
const supported = () =>
  "Notification" in window &&
  "PushManager" in window &&
  "serviceWorker" in navigator &&
  isSecureContext;
type PushInfo = { key: string | null; devices: number };
function publicKey(value: string) {
  return Uint8Array.from(
    atob(value.replace(/-/g, "+").replace(/_/g, "/")),
    (character) => character.charCodeAt(0),
  );
}
export default function PushSettings() {
  const { s, cmd, busy } = useGame();
  const preferences = s.devicePush;
  const [categories, setCategories] = useState<PushCategory[]>(
    preferences?.categories ?? defaultPushCategories,
  );
  const [info, setInfo] = useState<PushInfo>();
  const [message, setMessage] = useState("");
  const [working, setWorking] = useState(false);
  async function run(action: () => Promise<void>) {
    setWorking(true);
    setMessage("");
    try {
      await action();
    } catch {
      setMessage(
        "This device could not finish the request. Check its browser permission and connection.",
      );
    } finally {
      setWorking(false);
    }
  }
  async function status() {
    const response = await cmd<PushInfo>("pushInfo");
    if (response) setInfo(response.result);
    return response?.result;
  }
  async function sendTest(background: boolean) {
    const device = await (
      await navigator.serviceWorker.getRegistration()
    )?.pushManager?.getSubscription();
    if (!device) {
      setMessage("Connect this device first.");
      return;
    }
    const payload = background
      ? { endpoint: device.endpoint, background: true }
      : device.endpoint;
    if (await cmd("pushTest", payload)) {
      setMessage(
        background
          ? "Background test queued. Close MarketQuest now and check the notification tray in about 15 seconds."
          : "The push service accepted the test. Check your phone notifications.",
      );
    }
  }
  if (s.privateLearning) return null;
  const disabled = busy || working;
  return (
    <section className="panel feature">
      <h2>Phone notifications</h2>
      <p>
        Optional background reminders for verified adult accounts. Delivery
        depends on your phone, browser and the daily scheduler. On iPhone, open
        MarketQuest from its Home Screen icon.
      </p>
      <fieldset className="notification-categories" data-tour-anchor="notification-categories">
        <legend>Device notification categories</legend>
        {Object.entries(pushCategories).map(([key, category]) => {
          const id = key as PushCategory;
          return (
            <label key={key}>
              <input
                type="checkbox"
                checked={categories.includes(id)}
                onChange={(event) =>
                  setCategories(
                    event.target.checked
                      ? [...categories, id]
                      : categories.filter((item) => item !== id),
                  )
                }
              />
              <span>{category.label}</span>
            </label>
          );
        })}
      </fieldset>
      <p>
        Device reminders use the time zone, preferred time and quiet hours saved
        in your profile. Vercel Hobby runs the delivery check once a day around
        18:30–19:29 IST. A time outside that check window may receive no
        reminder.
      </p>
      <div className="lesson-adapt" data-tour-anchor="notification-actions">
        <button
          className="secondary"
          disabled={disabled || categories.length === 0}
          onClick={() =>
            void run(async () => {
              if (!supported()) {
                setMessage(
                  "Use a compatible browser or open the installed app on iPhone.",
                );
                return;
              }
              if (!info) {
                const availability = await status();
                setMessage(
                  availability?.key
                    ? "Select Connect device to grant browser permission."
                    : "Device notifications are unavailable for this account or deployment.",
                );
                return;
              }
              const known = info;
              if (!known?.key) {
                setMessage(
                  "Device notifications are unavailable for this account or deployment.",
                );
                return;
              }
              // The browser permission request must retain the user's button gesture.
              if (Notification.permission === "default") {
                const permission = await Notification.requestPermission();
                setMessage(
                  permission === "granted"
                    ? "Permission granted. Tap Connect device to finish."
                    : "Allow MarketQuest notifications in your browser settings to connect this device.",
                );
                return;
              }
              if (Notification.permission !== "granted") {
                setMessage(
                  "Allow MarketQuest notifications in your browser settings to connect this device.",
                );
                return;
              }
              const registration =
                await navigator.serviceWorker.getRegistration();
              if (!registration?.active) {
                setMessage(
                  "Reload once after app installation, then try again.",
                );
                return;
              }
              const device =
                (await registration.pushManager.getSubscription()) ??
                (await registration.pushManager.subscribe({
                  userVisibleOnly: true,
                  applicationServerKey: publicKey(known.key),
                }));
              if (
                await cmd("pushConnect", {
                  subscription: device.toJSON(),
                  categories,
                })
              ) {
                await status();
                setMessage(
                  "This device is connected. Send a test to check delivery.",
                );
              }
            })
          }
        >
          {!info
            ? "Check device availability"
            : "Connect device and save categories"}
        </button>
        {preferences?.enabled && (
          <>
            <button
              className="secondary"
              disabled={disabled}
              onClick={() => void run(() => sendTest(false))}
            >
              Send a test
            </button>
            <button
              className="secondary"
              disabled={disabled}
              onClick={() => void run(() => sendTest(true))}
            >
              Test with the app closed
            </button>
            <button
              className="secondary"
              disabled={disabled}
              onClick={() =>
                void run(async () => {
                  await disconnectBrowserPush(cmd);
                  await status();
                  setMessage("This device is disconnected.");
                })
              }
            >
              Disconnect this device
            </button>
            <button
              className="secondary"
              disabled={disabled}
              onClick={() =>
                void run(async () => {
                  if (
                    await cmd("pushPreferences", { enabled: false, categories })
                  ) {
                    if (supported()) await disconnectBrowserPush(cmd);
                    await status();
                    setMessage(
                      "Background notifications are off on all devices.",
                    );
                  }
                })
              }
            >
              Turn off all devices
            </button>
          </>
        )}
      </div>
      {info?.key && (
        <p>
          {info.devices} connected {info.devices === 1 ? "device" : "devices"}
        </p>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
