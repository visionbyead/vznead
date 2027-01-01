// Keeps the whole app on this computer, so it opens with no internet. A new version is fetched in the background and used the next time you open it.
const C = 'admin-__VERSION__', FILES = __FILES__, FONT = 'admin-fonts';
addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('admin-') && x !== C && x !== FONT).map(x => caches.delete(x)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url); if (q.method !== 'GET') return;
  if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) return e.respondWith(caches.open(FONT).then(async c => { const old = await c.match(q.url); const net = fetch(q).then(r => { if (r.ok || r.type === 'opaque') c.put(q.url, r.clone()); return r; }); if (old) { net.catch(() => {}); return old; } return net; }));
  if (u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  e.respondWith(caches.open(C).then(c => c.match(q.mode === 'navigate' ? './' : q, { ignoreSearch: true })).then(r => r || fetch(q)));
});
