// Added to the app's service worker. Shows the oven timer's reminders, sent by the sign-in service (worker/src/reminders.ts),
// even when the app is closed. Tapping one opens the timer.
self.addEventListener('push', (event) => {
  let r = {};
  try {
    r = event.data.json();
  } catch {
    /* shown with the default words below */
  }
  event.waitUntil(
    self.clients.matchAll({ type: 'window' }).then((open) => {
      // The app is on screen and shows its own reminder.
      if (!r.test && open.some((c) => c.visibilityState === 'visible')) return;
      return self.registration.showNotification(r.title || 'Christmas dinner', {
        body: r.body || 'Open Blackwood Hub for the next step.',
        tag: r.tag || 'dinner',
        renotify: true,
        requireInteraction: true,
        vibrate: [400, 150, 400, 150, 400],
        icon: 'icon-192.png'
      });
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((open) =>
      open.length ? open[0].focus() : self.clients.openWindow(`${self.registration.scope}#dinner`)
    )
  );
});
