// The only part of VZN.EAD Admin that runs on a server. It does two things:
// 1. Sign in with GitHub. The long-lived key stays in a cookie that page code cannot read; the app only gets a short-lived one, in memory.
//    Only the owner of the repo gets in (or the accounts in the variable ADMIN_LOGINS, with commas). Signing out cancels the key at GitHub too.
// 2. Fetches the cover picture of a YouTube video, because browsers may not copy it directly.
import { randomBytes, createHash } from 'node:crypto';
export const config = { path: '/api/*', rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
const E = k => process.env[k] || '', WEB = () => E('GITHUB_WEB') || 'https://github.com';
const b64 = b => Buffer.from(b).toString('base64url');
const cookie = (k, v, age, site) => `${k}=${v}; Path=/api; HttpOnly; Secure; SameSite=${site}; Max-Age=${age}`;
const read = (q, k) => (q.headers.get('cookie') || '').split(/; */).map(x => x.split('=')).find(x => x[0] === k)?.[1] || '';
const json = (o, status = 200, cookies = []) => { const h = new Headers({ 'content-type': 'application/json', 'cache-control': 'no-store' }); cookies.forEach(c => h.append('set-cookie', c)); return new Response(JSON.stringify(o), { status, headers: h }); };
const go = (to, cookies = []) => { const h = new Headers({ location: to, 'cache-control': 'no-store' }); cookies.forEach(c => h.append('set-cookie', c)); return new Response(null, { status: 302, headers: h }); };
const ask = async p => { const r = await fetch(WEB()+'/login/oauth/access_token', { method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/json' }, body: JSON.stringify({ client_id: E('GITHUB_CLIENT_ID'), client_secret: E('GITHUB_CLIENT_SECRET'), ...p }) }); return r.ok ? r.json() : {}; };
const HALF_YEAR = 15552000, API = () => E('GITHUB_API') || 'https://api.github.com', REPO = () => E('GITHUB_REPO') || 'visionbyead/vznead';
const owner = async token => { const r = await fetch(API()+'/user', { headers: { authorization: 'Bearer '+token, accept: 'application/vnd.github+json', 'user-agent': 'vznead-admin' } }); const who = r.ok && (await r.json()).login; return !!who && (E('ADMIN_LOGINS') || REPO().split('/')[0]).toLowerCase().split(/[ ,]+/).includes(who.toLowerCase()); };
const cancel = token => fetch(`${API()}/applications/${E('GITHUB_CLIENT_ID')}/token`, { method: 'DELETE', headers: { authorization: 'Basic '+Buffer.from(E('GITHUB_CLIENT_ID')+':'+E('GITHUB_CLIENT_SECRET')).toString('base64'), accept: 'application/vnd.github+json', 'content-type': 'application/json', 'user-agent': 'vznead-admin' }, body: JSON.stringify({ access_token: token }) }).catch(() => {});

export default async q => {
  const u = new URL(q.url), at = u.pathname.replace(/^\/api\//, ''), back = u.origin+'/api/callback';
  if (!E('GITHUB_CLIENT_ID') || !E('GITHUB_CLIENT_SECRET')) return json({ error: 'setup' }, 503);
  if (at === 'login' && q.method === 'GET') {
    const state = b64(randomBytes(24)), proof = b64(randomBytes(40)), p = new URLSearchParams({ client_id: E('GITHUB_CLIENT_ID'), redirect_uri: back, state, code_challenge: b64(createHash('sha256').update(proof).digest()), code_challenge_method: 'S256' });
    return go(`${WEB()}/login/oauth/authorize?${p}`, [cookie('vzn_try', `${state}.${proof}`, 600, 'Lax')]);
  }
  if (at === 'callback' && q.method === 'GET') {
    const [state, proof] = read(q, 'vzn_try').split('.'), drop = cookie('vzn_try', '', 0, 'Lax');
    if (!state || state !== u.searchParams.get('state') || !u.searchParams.get('code')) return go('/?in#/signin/no', [drop]);
    const t = await ask({ code: u.searchParams.get('code'), redirect_uri: back, code_verifier: proof });
    if (!t.access_token || !t.refresh_token) return go('/?in#/signin/no', [drop]);
    if (!await owner(t.access_token).catch(() => false)) { await cancel(t.access_token); return go('/?in#/signin/who', [drop]); }
    return go('/?in', [drop, cookie('vzn_key', t.refresh_token, t.refresh_token_expires_in || HALF_YEAR, 'Strict')]);
  }
  // everything below is only for the app itself, not for other websites
  if (q.headers.get('sec-fetch-site') !== 'same-origin') return json({ error: 'no' }, 403);
  if (at === 'token' && q.method === 'POST') {
    const key = read(q, 'vzn_key'); if (!key) return json({ error: 'signin' }, 401);
    let t; try { t = await ask({ grant_type: 'refresh_token', refresh_token: key }); } catch { return json({ error: 'github' }, 502); }
    if (!t.access_token) return t.error ? json({ error: 'signin' }, 401, [cookie('vzn_key', '', 0, 'Strict')]) : json({ error: 'github' }, 502);
    return json({ token: t.access_token, seconds: t.expires_in || 28800, repo: REPO(), branch: E('PUBLISH_BRANCH') || 'main', api: API(), site: E('SITE_CHECK') || 'https://visionbyead.com', stats: E('UMAMI_SHARE') }, 200, t.refresh_token ? [cookie('vzn_key', t.refresh_token, t.refresh_token_expires_in || HALF_YEAR, 'Strict')] : []);
  }
  if (at === 'logout' && q.method === 'POST') { // using the long-lived key once more makes it worthless, then the new one is cancelled
    const key = read(q, 'vzn_key'); if (key) { const t = await ask({ grant_type: 'refresh_token', refresh_token: key }).catch(() => ({})); if (t.access_token) await cancel(t.access_token); }
    return json({ ok: 1 }, 200, [cookie('vzn_key', '', 0, 'Strict')]);
  }
  if (at === 'still' && q.method === 'GET') {
    const id = u.searchParams.get('id') || ''; if (!read(q, 'vzn_key')) return json({ error: 'signin' }, 401); if (!/^[\w-]{11}$/.test(id)) return json({ error: 'id' }, 400);
    if (u.searchParams.get('from') === 'instagram') { // the picture of a public post
      const r = await fetch(`https://www.instagram.com/p/${id}/media/?size=l`, { headers: { 'user-agent': 'Mozilla/5.0' } }).catch(() => null); if (r && r.ok && /^image\//.test(r.headers.get('content-type') || '')) return new Response(await r.arrayBuffer(), { headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=3600' } }); return json({ error: 'none' }, 404); }
    for (const n of ['maxresdefault', 'sddefault', 'hqdefault']) { const r = await fetch(`https://i.ytimg.com/vi/${id}/${n}.jpg`); if (r.ok) return new Response(await r.arrayBuffer(), { headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=3600' } }); }
    return json({ error: 'none' }, 404);
  }
  if (at === 'title' && q.method === 'GET') {
    const id = u.searchParams.get('id') || ''; if (!read(q, 'vzn_key')) return json({ error: 'signin' }, 401); if (!/^[\w-]{11}$/.test(id)) return json({ error: 'id' }, 400);
    const r = await fetch('https://www.youtube.com/oembed?format=json&url=https://youtu.be/'+id).catch(() => null), j = r && r.ok ? await r.json().catch(() => ({})) : {}; return json({ title: String(j.title || '').slice(0, 200) });
  }
  return json({ error: 'nothing here' }, 404);
};
