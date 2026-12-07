// Trajeto · service worker v9.43.0
// Abre logo a partir da cópia guardada no telemóvel e procura a versão nova por trás.
// Os pedidos à nuvem (conta, dados, agenda, pagamentos) vão SEMPRE à internet e nunca são guardados.
const CACHE_NAME = 'trajeto-app-v9430';
const RUNTIME = 'trajeto-runtime-v1';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  '/apple-touch-icon-v5.png',
  '/favicon-v5.png'
];
const SO_REDE = /(firestore\.googleapis\.com|identitytoolkit\.googleapis\.com|securetoken\.googleapis\.com|firebaseinstallations|googleapis\.com\/(calendar|oauth|upload)|accounts\.google\.com|workers\.dev|google-analytics\.com|googletagmanager\.com|stripe\.com|maps\.googleapis\.com)/;
const BIBLIOTECAS = /(www\.gstatic\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net)/;

self.addEventListener('install', (event) => {
  event.waitUntil(
    // cada ficheiro à parte: se um faltar, a instalação não falha
    caches.open(CACHE_NAME).then((cache) => Promise.all(ASSETS.map((a) => cache.add(new Request(a, { cache: 'reload' })).catch(() => null))))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME && k !== RUNTIME).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

function guardar(cacheNome, req, res){
  if(res && (res.ok || res.type === 'opaque')){ const c = res.clone(); caches.open(cacheNome).then((cache) => cache.put(req, c)).catch(() => {}); }
  return res;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if(req.method !== 'GET') return;
  const url = new URL(req.url);
  if(SO_REDE.test(url.href)) return;                       // sempre à internet, nunca guardado

  const mesmaOrigem = url.origin === self.location.origin;
  const eApp = req.mode === 'navigate' || (mesmaOrigem && /\/app\/(index\.html)?$/.test(url.pathname));

  if(eApp){
    // a app abre da cópia guardada (instantâneo) e atualiza a cópia em segundo plano
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const guardada = (await cache.match(req, { ignoreSearch: true })) || (await cache.match('./', { ignoreSearch: true })) || (await cache.match('./index.html'));
      const daRede = fetch(req).then((res) => { if(res && res.ok && mesmaOrigem && /\/app\/(index\.html)?$/.test(url.pathname)) cache.put('./', res.clone()).catch(() => {}); return res; });
      if(guardada){ event.waitUntil(daRede.catch(() => {})); return guardada; }
      return daRede;
    })());
    return;
  }
  if(mesmaOrigem || BIBLIOTECAS.test(url.host)){
    // ícones, manifesto e bibliotecas: cópia guardada primeiro, atualizada por trás
    const nome = mesmaOrigem ? CACHE_NAME : RUNTIME;
    event.respondWith(caches.open(nome).then(async (cache) => {
      const guardada = await cache.match(req);
      const daRede = fetch(req).then((res) => guardar(nome, req, res));
      if(guardada){ event.waitUntil(daRede.catch(() => {})); return guardada; }
      return daRede.catch(() => caches.match(req));
    }));
  }
  // tudo o resto: comportamento normal do browser
});
