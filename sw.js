/* Réseau d'abord, copie locale si hors ligne. */
const CACHE = 'mes-heures-v13';
const FILES = ['./', 'index.html', 'style.css', 'calc.js', 'data.js', 'life.js', 'contract.js', 'pdfread.js', 'store.js', 'firebase-config.js', 'sync.js', 'app.js', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png', 'exemples/contrat.pdf', 'exemples/fiche-octobre.pdf', 'exemples/fiche-novembre.pdf'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true }))));
});
