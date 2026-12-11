/*
 * Service worker du module (périmètre /module/ uniquement).
 * - Précache : page du module, scripts/styles (dont les données du mode ?mock), photos de signalétique.
 * - Pages : réseau d'abord, repli sur la page en cache (fonctionne hors connexion).
 * - Modèle du navire (GET /flotte/{code}, servi par le back) : gardé en IndexedDB par l'application avec son
 *   ETag (src/services/flotte), pas par le service worker.
 * - Photos : cache puis mise à jour en arrière-plan.
 * - API /reservation/ : JAMAIS mise en cache par le service worker (données de réservation).
 *   Les disponibilités consultées sont gardées en IndexedDB par l'application, marquées
 *   « potentiellement obsolètes », et aucune confirmation n'est possible hors connexion.
 */
const VERSION = 'cf-module-v2';
const scope = new URL('./', self.registration.scope).href;
const SHIP_FILES = [
  'ships/mse/signage/panneau-pont-9.webp', 'ships/mse/signage/panneau-pont-10.webp',
].map(file => new URL(file, scope).href);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    let assets = [];
    try {
      const list = await fetch(new URL('precache.json', scope), { cache: 'no-store' });
      if (list.ok) assets = (await list.json()).map(file => new URL(file, scope).href);
    } catch { /* build de développement : pas de liste */ }
    const shell = await fetch(scope, { cache: 'reload' });
    if (shell.ok) await cache.put(scope, shell);
    await Promise.allSettled([...SHIP_FILES, ...assets].map(url => cache.add(url)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('cf-module-') && key !== VERSION) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.includes('/reservation/')) return;

  if (request.mode === 'navigate') {
    if (!url.href.startsWith(scope)) return;
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok && response.headers.get('content-type')?.includes('text/html')) {
          (await caches.open(VERSION)).put(scope, response.clone());
        }
        return response;
      } catch {
        return (await caches.match(scope)) ?? Response.error();
      }
    })());
    return;
  }

  const isAsset = url.pathname.includes('/assets/');
  const isShipFile = url.href.startsWith(new URL('ships/', scope).href);
  if (!isAsset && !isShipFile) return;
  event.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const cached = await cache.match(request);
    const network = fetch(request).then(response => {
      if (response.ok) cache.put(request, response.clone());
      return response;
    });
    if (cached) {
      if (isShipFile) event.waitUntil(network.catch(() => undefined));
      return cached;
    }
    return network;
  })());
});
