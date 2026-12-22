// Added to the app's service worker: tapping an oven timer notification opens the timer.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((open) =>
      open.length ? open[0].focus() : self.clients.openWindow(`${self.registration.scope}#dinner`)
    )
  );
});
