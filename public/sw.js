// Retire the legacy Workbox worker and its caches without touching other registrations.
self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    const scope = self.registration.scope;
    await Promise.all(
      names.filter((name) => name.startsWith("workbox-precache-") && name.endsWith(scope))
        .map((name) => caches.delete(name)),
    );
    await self.clients.claim();
    await self.registration.unregister();
  })());
});
