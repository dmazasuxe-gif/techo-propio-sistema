/* Service worker mínimo para las alertas del sistema (no guarda caché ni intercepta páginas).
   Permite mostrar notificaciones en Android/iPhone y abrir el sistema al tocarlas. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/sistema';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if (c.url.includes('/sistema') && 'focus' in c) return c.focus();
      }
      return self.clients.openWindow(url);
    })
  );
});
