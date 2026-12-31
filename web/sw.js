// Application installable : la page est lue sur le réseau quand il répond, sinon dans la copie gardée sur l'appareil.
// Page, manifeste et icônes seulement. Aucune donnée personnelle ne passe ici : la progression reste dans le stockage du navigateur.
const CACHE = 'sigma52', FILES = ['./', 'manifest.webmanifest', 'icone-192.png', 'icone-512.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  const key = e.request.mode === 'navigate' ? './' : e.request, copy = () => caches.match(key);
  e.respondWith(Promise.race([
    fetch(e.request).then((r) => { if (r.ok) { const k = r.clone(); caches.open(CACHE).then((c) => c.put(key, k)); } return r; }),
    new Promise((_, no) => setTimeout(no, 6000)), // réseau trop lent : on passe à la copie
  ]).catch(() => copy().then((r) => r || fetch(e.request))));
});
