// Keeps the whole app on this computer, so it opens with no internet. A new version is fetched in the background and used the next time you open it.
const C = 'admin-__VERSION__', FILES = __FILES__, FONT = 'admin-fonts';
addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('admin-') && x !== C && x !== FONT).map(x => caches.delete(x)))).then(() => clients.claim())));
// the site preview: the open admin page makes it, and this hands it over. Videos can be asked for in parts, so they loop and seek
const ask = async p => { const l = (await clients.matchAll({ type: 'window', includeUncontrolled: true })).filter(c => !new URL(c.url).pathname.startsWith('/preview/')); return Promise.any(l.map(c => new Promise((ok, no) => { const m = new MessageChannel(); m.port1.onmessage = e => e.data ? ok(e.data) : no(); setTimeout(no, 60000); c.postMessage({ preview: p }, [m.port2]); }))).catch(() => null); };
const shown = async (q, u) => {
  const a = await ask(decodeURIComponent(u.pathname)); if (!a) return new Response('The preview is closed.', { status: 404, headers: { 'content-type': 'text/plain' } });
  if (a.html) return new Response(a.html, { status: a.status, headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': a.csp, 'referrer-policy': 'strict-origin-when-cross-origin', 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' } });
  const n = a.blob.size, r = /^bytes=(\d+)-(\d*)$/.exec(q.headers.get('range') || ''), h = { 'content-type': a.type, 'accept-ranges': 'bytes', 'x-content-type-options': 'nosniff' }; if (!r) return new Response(a.blob, { headers: { ...h, 'content-length': n } });
  const s = +r[1], e = Math.min(n-1, r[2] ? +r[2] : n-1); return s > e ? new Response(null, { status: 416, headers: { 'content-range': 'bytes */'+n } }) : new Response(a.blob.slice(s, e+1), { status: 206, headers: { ...h, 'content-length': e-s+1, 'content-range': `bytes ${s}-${e}/${n}` } });
};
addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url); if (q.method !== 'GET') return;
  if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) return e.respondWith(caches.open(FONT).then(async c => { const old = await c.match(q.url); const net = fetch(q).then(r => { if (r.ok || r.type === 'opaque') c.put(q.url, r.clone()); return r; }); if (old) { net.catch(() => {}); return old; } return net; }));
  if (u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  if (u.pathname.startsWith('/preview/')) return e.respondWith(shown(q, u));
  e.respondWith(caches.open(C).then(c => c.match(q.mode === 'navigate' ? './' : q, { ignoreSearch: true })).then(r => r || fetch(q)));
});
