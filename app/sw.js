const CACHE_NAME = 'trajeto-app-v9370';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  '/apple-touch-icon-v5.png',
  '/favicon-v5.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    // cada ficheiro à parte: se um faltar, a instalação não falha
    caches.open(CACHE_NAME).then((cache) => Promise.all(ASSETS.map((a) => cache.add(a).catch(() => null))))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Rede primeiro: sempre tenta buscar a versão mais recente.
// Só usa a cópia guardada se não houver internet (fallback offline).
self.addEventListener('fetch', (event) => {
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        const copia = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copia));
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
