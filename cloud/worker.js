// Plays the full films kept in Cloudflare R2. It can only read: nobody can add, change, list or delete a film through this address.
export default { async fetch(q, env) {
  if (q.method !== 'GET' && q.method !== 'HEAD') return new Response('No', { status: 405, headers: { allow: 'GET, HEAD' } });
  const name = new URL(q.url).pathname.slice(1); if (!/^[a-z0-9-]+\.mp4$/.test(name)) return new Response('Not found', { status: 404 });
  const h = new Headers({ 'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex' });
  if (q.method === 'HEAD') { const o = await env.FILMS.head(name); if (!o) return new Response(null, { status: 404 }); h.set('etag', o.httpEtag); h.set('content-length', o.size); return new Response(null, { headers: h }); }
  // browsers ask for a film in parts, which is how skipping ahead works
  const m = /^bytes=(\d*)-(\d*)$/.exec(q.headers.get('range') || ''), a = m && m[1] !== '' ? +m[1] : null, b = m && m[2] !== '' ? +m[2] : null;
  const range = a != null ? (b != null && b >= a ? { offset: a, length: b-a+1 } : b == null ? { offset: a } : undefined) : b ? { suffix: b } : undefined;
  let o; try { o = await env.FILMS.get(name, range && { range }); } catch { const x = await env.FILMS.head(name); return x ? new Response(null, { status: 416, headers: { 'content-range': `bytes */${x.size}` } }) : new Response('Not found', { status: 404 }); }
  if (!o) return new Response('Not found', { status: 404 });
  h.set('etag', o.httpEtag); if (!range) { h.set('content-length', o.size); return new Response(o.body, { headers: h }); }
  const from = range.suffix ? Math.max(0, o.size-range.suffix) : a, to = range.length ? Math.min(from+range.length, o.size)-1 : o.size-1;
  h.set('content-range', `bytes ${from}-${to}/${o.size}`); h.set('content-length', to-from+1); return new Response(o.body, { status: 206, headers: h });
} };
