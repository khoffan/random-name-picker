/* eslint-disable no-restricted-globals */
// Earlier versions of this site were cached by a service worker at this URL.
// This one removes that cache and itself, so that returning visitors get the current site.
self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    await Promise.all((await caches.keys()).map((key) => caches.delete(key)));
    await self.registration.unregister();
    (await self.clients.matchAll({ type: 'window' })).forEach((client) => client.navigate(client.url));
  })());
});
