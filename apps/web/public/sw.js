const CACHE = "sevak-static-v1";
const urls = ["/offline.html", "/icon-192.png", "/icon-512.png"];
self.addEventListener("install", (event) =>
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(urls))),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("sevak-static-") && k !== CACHE)
            .map((k) => caches.delete(k)),
        ),
      ),
  ),
);
self.addEventListener("fetch", (event) => {
  const req = event.request,
    url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(() => caches.match("/offline.html")));
    return;
  }
  if (urls.includes(url.pathname))
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req)));
});
self.addEventListener("push", (event) => {
  const data = event.data?.json()?.data;
  if (data)
    event.waitUntil(
      self.registration.showNotification("SEVAK (सेवक)", {
        body: data.body,
        icon: "/icon-192.png",
        tag: data.notice,
      }),
    );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(clients.openWindow("/inbox"));
});
