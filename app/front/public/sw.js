const CACHE = 'corsicaferries-v3';
const shell = new URL('./', self.registration.scope).href;
const plans = ['7', '8', '11', 'background'].map(name => new URL(`ships/${name}.svg`, shell).href);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const response = await fetch(shell, { cache: 'reload' });
    if (!response.ok) throw new Error('Accueil inaccessible');
    const manifest = await fetch(new URL('offline-assets.json', shell), { cache: 'reload' });
    if (!manifest.ok) throw new Error('Ressources hors ligne inaccessibles');
    const assets = (await manifest.json()).map(file => new URL(file, shell).href);
    await cache.addAll([...new Set([...plans, ...assets])]);
    await cache.put(shell, response);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('corsicaferries-') && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || !url.href.startsWith(shell) || url.pathname.includes('/reservation/')) return;
  if (request.mode === 'navigate' && url.pathname !== new URL(shell).pathname && url.pathname !== new URL('index.html', shell).pathname) return;
  if (request.mode !== 'navigate' && !plans.includes(url.href) && !url.pathname.includes('/assets/')) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(request);
      if (response.ok) await cache.put(request.mode === 'navigate' ? shell : request, response.clone());
      return response;
    } catch {
      return (await cache.match(request.mode === 'navigate' ? shell : request)) ?? Response.error();
    }
  })());
});



