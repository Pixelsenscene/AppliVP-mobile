/* Mode hors-ligne : au premier chargement, tous les fichiers de l'application sont gardés sur l'appareil.
   Ensuite : avec du réseau on prend toujours la dernière version publiée (et on met la copie à jour) ; sans réseau on sert la copie gardée.
   Le nom du cache porte la version : une nouvelle version remplace l'ancienne copie. La ligne VERSION est écrite par tools/set-version.js (ne pas la modifier à la main). */
const VERSION = '1.3.5';
const CACHE = 'vp-app-' + VERSION;
const FILES = ['./', 'index.html', 'style.css', 'mobile.css', 'manifest.webmanifest', 'version.js', 'access.js', 'geometry.js', 'shapes.js', 'data.js', 'io.js', 'parc.js', 'screens.js', 'panels.js', 'mobile.js', 'view3d.js', 'app.js', 'vendor/html2canvas.min.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(FILES.map(f => fetch(f, { cache: 'reload' }).then(r => { if (r.ok) return c.put(f, r); }).catch(() => null)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('vp-app-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url);
  if (q.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try {
      const r = await fetch(q, { cache: 'no-cache' });
      if (r.ok) c.put(q.mode === 'navigate' ? 'index.html' : q, r.clone());
      return r;
    } catch (_) {
      return (await c.match(q, { ignoreSearch: true })) || (q.mode === 'navigate' ? await c.match('index.html') : null) || Response.error();
    }
  })());
});
