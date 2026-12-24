/* network first, so updates show at once; cache is only the offline fallback */
const C = 'acacia-logistics-v1-home1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(clients.claim()));
self.addEventListener('fetch', e => {
  const q = e.request;
  if (q.method !== 'GET' || new URL(q.url).origin !== location.origin) return;
  e.respondWith(fetch(q).then(r => { if (r.ok) { const copy = r.clone(); caches.open(C).then(c => c.put(q, copy)); } return r; }).catch(() => caches.match(q)));
});
