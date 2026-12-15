// Imported by the generated service worker.
// Opens the right screen when a reminder notification is tapped, and shows
// server-sent reminders once a push service has been connected.
// The app may live in a folder, such as /DearDay/, so addresses are worked out from there.
const inApp = (path) => new URL(String(path || '/').replace(/^\//, ''), self.registration.scope).href;

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = {}; }
  event.waitUntil(
    self.registration.showNotification(data.title || 'DearDay', {
      body: data.body || 'You have a reminder.',
      icon: inApp('/icon-192.png'),
      tag: data.tag,
      data: { url: data.url || '/plan' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = inApp(event.notification.data && event.notification.data.url);
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((tabs) => {
      const tab = tabs[0];
      if (tab) return tab.focus().then((t) => t.navigate(url)).catch(() => self.clients.openWindow(url));
      return self.clients.openWindow(url);
    }),
  );
});
