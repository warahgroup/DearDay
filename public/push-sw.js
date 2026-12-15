// Imported by the generated service worker.
// Opens the right screen when a reminder notification is tapped, and shows
// server-sent reminders once a push service has been connected.
self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = {}; }
  event.waitUntil(
    self.registration.showNotification(data.title || 'DearDay', {
      body: data.body || 'You have a reminder.',
      icon: '/icon-192.png',
      tag: data.tag,
      data: { url: data.url || '/plan' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((tabs) => {
      const tab = tabs[0];
      if (tab) return tab.focus().then((t) => t.navigate(url)).catch(() => self.clients.openWindow(url));
      return self.clients.openWindow(url);
    }),
  );
});
