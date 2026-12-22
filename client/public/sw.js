// Cache large immutable assets so later visits start fast and practice mode works without a connection.
const C = 'sportstreak-demo';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== C).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname === '/healthz') return; const heavy = /\/assets\//.test(u.pathname); e.respondWith(caches.open(C).then(async c => { const hit = await c.match(e.request, { ignoreSearch: !heavy }); const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }); if (heavy && hit) { net.catch(() => {}); return hit; } return net.catch(() => hit ?? Response.error()); })); });
