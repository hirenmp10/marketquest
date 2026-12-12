const cacheName = "marketquest-public-guide-v5";
const assets = [
  "/offline.html",
  "/manifest.webmanifest",
  "/icon-192.png",
  "/icon-512.png",
];
self.addEventListener("install", (e) => {
  e.waitUntil(
    caches
      .open(cacheName)
      .then((c) =>
        c.addAll(assets.map((url) => new Request(url, { cache: "reload" }))),
      )
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (k) =>
                k.startsWith("marketquest-public-guide-") && k !== cacheName,
            )
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (e) => {
  if (
    e.request.method !== "GET" ||
    new URL(e.request.url).origin !== self.location.origin
  )
    return;
  if (e.request.mode === "navigate")
    e.respondWith(fetch(e.request).catch(() => caches.match("/offline.html")));
  else if (assets.includes(new URL(e.request.url).pathname))
    e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request)));
});

const destinations = new Set(["/quests", "/learn", "/friends", "/notices"]);
self.addEventListener("push", (event) => {
  let payload;
  try { payload = event.data?.json(); } catch { return; }
  if (!payload || !destinations.has(payload.path) ||
      typeof payload.body !== "string" || payload.body.length > 120 ||
      !/^mq-(?:test|\d{4}-\d{2}-\d{2})$/.test(payload.tag)) return;
  event.waitUntil(self.registration.showNotification("MarketQuest", {
    body: payload.body,
    tag: payload.tag,
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    data: { path: payload.path },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = event.notification.data?.path;
  if (!destinations.has(path)) return;
  const target = new URL(path, self.location.origin).href;
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const client = clients.find((window) => window.url === target) ||
      clients.find((window) => new URL(window.url).origin === self.location.origin);
    if (client) {
      const opened = client.url === target ? client : await client.navigate(target).catch(() => null);
      if (opened) return opened.focus();
    }
    return self.clients.openWindow(target);
  })());
});
