// Trajeto · service worker da RAIZ do site — v9.43.0 (desativação)
// O site de pedidos e o blog já não usam service worker: abrem sempre a versão mais recente.
// Este ficheiro existe só para limpar telemóveis que ainda tinham o antigo instalado
// (o antigo guardava tudo, inclusive pedidos à nuvem, e apagava a cópia da app do motorista).
// A app do motorista (/app/) tem o seu próprio service worker e não é afetada.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try{ await self.registration.unregister(); }catch(e){}
  })());
});
// sem "fetch": tudo vai diretamente à internet, como num site normal
