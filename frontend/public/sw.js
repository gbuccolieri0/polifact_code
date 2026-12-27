/* VotoChiaro — Minimal Network-First Service Worker (PWA Install + Android Web Share Target) */
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// Pass-through puro verso la rete: garantisce sempre l'ultima versione dell'app e attiva PWA / share_target su Chrome Android
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(fetch(event.request));
});
