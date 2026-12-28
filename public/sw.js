// Offline copy of the site. Pages and data come from the network first, so nothing old is shown while there is one.
const CACHE = 'site-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
// The page names what it loaded before this worker was in charge.
self.addEventListener('message', e => e.waitUntil((async () => {
  if (!Array.isArray(e.data)) return;
  const cache = await caches.open(CACHE);
  await Promise.all(e.data.map(async u => { if (!(await cache.match(u, { ignoreSearch: true }))) await cache.add(u).catch(() => {}); }));
})()));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  // Files under assets/ carry their version in the name.
  e.respondWith(url.pathname.includes('/assets/') ? cacheFirst(e.request) : networkFirst(e.request));
});
const keyOf = r => { const u = new URL(r.url); return u.origin + u.pathname; };
async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  return (await cache.match(keyOf(request))) ?? store(cache, request, await fetch(request));
}
async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try { return await store(cache, request, await fetch(request)); } catch (error) {
    const held = await cache.match(keyOf(request));
    if (held) return held;
    throw error;
  }
}
async function store(cache, request, response) {
  if (response.ok && !response.redirected) await cache.put(keyOf(request), response.clone());
  return response;
}
