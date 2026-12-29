// Service worker of the installed CRM: shows the bell's notices as system notifications
// (sent by `features/notifications/services/push.ts`) and opens what they point to.
// ponytail: push only, no fetch handler (no offline mode); add caching here if that is ever needed.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  const notice = event.data ? event.data.json() : {};
  event.waitUntil(
    self.registration.showNotification(notice.title || "Nuevo aviso", {
      body: notice.body || undefined,
      icon: "/icon-192.png",
      tag: notice.id,
      data: { href: notice.href || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.href || "/", self.location.origin);
  const url = target.origin === self.location.origin ? target.href : self.location.origin;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const open = windows.find((w) => new URL(w.url).origin === self.location.origin);
      if (open) {
        await open.focus();
        try {
          return await open.navigate(url);
        } catch {
          // A tab opened before this worker took over can't be steered: open a new one.
        }
      }
      return self.clients.openWindow(url);
    })(),
  );
});
