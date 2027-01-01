// The full films, kept in Cloudflare R2. Anyone can play one. Only the owner, signed in to VZN.EAD Admin, can add one, see the list or delete one. A stored film can never be replaced by another.
// Every limit stops well before the free plan ends. They are checked here, so nothing in a browser can get past them:
//   storage   stops at 8 GB     (free: 10 GB)
//   uploads   stops at 300 films a month, about 15,000 operations     (free: 1 million)
//   one film  up to 300 MB
//   plays     Cloudflare's free Workers plan stops at 100,000 requests a day, about 3 million a month     (free: 10 million)
const ROOM = 8e9, FREE = 10e9, MONTH = 300, EACH = 3e8, PART = 6e6, NAME = /^[a-z0-9-]{1,80}\.mp4$/;

// every stored film, its size, and how much of each limit is used
const usage = async env => { const films = []; let c; do { const l = await env.FILMS.list({ cursor: c }); films.push(...l.objects.map(o => ({ name: o.key, size: o.size, at: +new Date(o.uploaded) }))); c = l.truncated ? l.cursor : null; } while (c);
  const n = new Date(), m = Date.UTC(n.getUTCFullYear(), n.getUTCMonth()); return { used: films.reduce((a, f) => a+f.size, 0), room: ROOM, free: FREE, month: films.filter(f => f.at >= m).length, months: MONTH, each: EACH, part: PART, films }; };

// the admin sends its short-lived GitHub key. GitHub says whose it is, and that is remembered for five minutes
const known = new Map();
const owner = async (q, env) => { const k = (q.headers.get('authorization') || '').replace(/^Bearer /, ''); if (!k) return false; const id = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(k)))].join(); if (known.get(id) > Date.now()) return true;
  const ask = p => fetch((env.GITHUB_API || 'https://api.github.com')+p, { headers: { authorization: 'Bearer '+k, accept: 'application/vnd.github+json', 'user-agent': 'vznead-films' } }).then(r => r.ok ? r.json() : null).catch(() => null);
  const who = await ask('/user'), repo = who && await ask('/repos/'+env.REPO); if (!who || String(who.login).toLowerCase() !== env.OWNER.toLowerCase() || !repo || !repo.permissions || !repo.permissions.push) return false;
  if (known.size > 50) known.clear(); known.set(id, Date.now()+3e5); return true; };

const admin = async (q, env, u, at) => {
  const from = q.headers.get('origin') || '', H = { 'cache-control': 'no-store', vary: 'origin', ...(env.ADMIN.split(',').includes(from) ? { 'access-control-allow-origin': from, 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, PUT', 'access-control-max-age': '86400' } : {}) }, send = (o, s = 200) => Response.json(o, { status: s, headers: H });
  if (q.method === 'OPTIONS') return new Response(null, { status: 204, headers: H }); if (!await owner(q, env)) return send({ error: 'signin' }, 401);
  if (at === 'usage' && q.method === 'GET') return send(await usage(env));
  const name = u.searchParams.get('name') || '', id = u.searchParams.get('id') || ''; if (!NAME.test(name)) return send({ error: 'name' }, 400);
  if (at === 'start' && q.method === 'POST') { const size = +u.searchParams.get('size'); if (!(size > 0 && size <= EACH)) return send({ error: 'big' }, 413); const now = await usage(env); if (now.films.some(f => f.name === name)) return send({ error: 'taken' }, 409); if (now.used+size > ROOM) return send({ error: 'full', ...now }, 507); if (now.month >= MONTH) return send({ error: 'month', ...now }, 429);
    return send({ id: (await env.FILMS.createMultipartUpload(name, { httpMetadata: { contentType: 'video/mp4' } })).uploadId }); }
  // the admin only offers this for a film that no project on the site and no draft uses
  if (at === 'delete' && q.method === 'POST') { if (!await env.FILMS.head(name)) return send({ error: 'gone', usage: await usage(env) }, 404); await env.FILMS.delete(name); return send({ usage: await usage(env) }); }
  if (!id) return send({ error: 'id' }, 400); const up = env.FILMS.resumeMultipartUpload(name, id);
  if (at === 'part' && q.method === 'PUT') { const n = +u.searchParams.get('n'), size = +q.headers.get('content-length'); if (!(n >= 1 && n <= EACH/PART && Number.isInteger(n) && size > 0 && size <= PART)) return send({ error: 'part' }, 400); const p = await up.uploadPart(n, q.body); return send({ partNumber: p.partNumber, etag: p.etag }); }
  if (at === 'stop' && q.method === 'POST') { await up.abort(); return send({ ok: 1 }); }
  // the real size is checked again at the end. A film that broke a limit is taken out at once
  if (at === 'done' && q.method === 'POST') { const o = await up.complete(await q.json()), now = await usage(env); if (o.size > EACH || now.used > ROOM) { await env.FILMS.delete(name); return send({ error: 'full' }, 507); } return send({ name, size: o.size, usage: now }); }
  return send({ error: 'nothing here' }, 404);
};

export default { async fetch(q, env) {
  const u = new URL(q.url), name = u.pathname.slice(1);
  if (name.startsWith('admin/')) try { return await admin(q, env, u, name.slice(6)); } catch (e) { console.error(e.message); return Response.json({ error: 'server' }, { status: 500, headers: env.ADMIN.split(',').includes(q.headers.get('origin')) ? { 'access-control-allow-origin': q.headers.get('origin') } : {} }); }
  if (q.method !== 'GET' && q.method !== 'HEAD') return new Response('No', { status: 405, headers: { allow: 'GET, HEAD' } });
  if (!NAME.test(name)) return new Response('Not found', { status: 404 });
  const h = new Headers({ 'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex' });
  if (q.method === 'HEAD') { const o = await env.FILMS.head(name); if (!o) return new Response(null, { status: 404 }); h.set('etag', o.httpEtag); h.set('content-length', o.size); return new Response(null, { headers: h }); }
  // browsers ask for a film in parts, which is how skipping ahead works
  const m = /^bytes=(\d*)-(\d*)$/.exec(q.headers.get('range') || ''), a = m && m[1] !== '' ? +m[1] : null, b = m && m[2] !== '' ? +m[2] : null;
  const range = a != null ? (b != null && b >= a ? { offset: a, length: b-a+1 } : b == null ? { offset: a } : undefined) : b ? { suffix: b } : undefined;
  let o; try { o = await env.FILMS.get(name, range && { range }); } catch { const x = await env.FILMS.head(name); return x ? new Response(null, { status: 416, headers: { 'content-range': `bytes */${x.size}` } }) : new Response('Not found', { status: 404 }); }
  if (!o) return new Response('Not found', { status: 404 });
  h.set('etag', o.httpEtag); if (!range) { h.set('content-length', o.size); return new Response(o.body, { headers: h }); }
  const from = range.suffix ? Math.max(0, o.size-range.suffix) : a, to = range.length ? Math.min(from+range.length, o.size)-1 : o.size-1; if (from >= o.size) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${o.size}` } });
  h.set('content-range', `bytes ${from}-${to}/${o.size}`); h.set('content-length', to-from+1); return new Response(o.body, { status: 206, headers: h });
} };
