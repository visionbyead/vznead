// A practice run of VZN.EAD Admin on this computer. Nothing here touches the real GitHub, Netlify or website.
//   http://localhost:4190  the admin app     http://localhost:4192  the practice main site     http://localhost:4193  the practice agency site
// node admin/practice.mjs          carry on with the practice copy
// node admin/practice.mjs --fresh  start again from the current content
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { execFileSync, spawn, spawnSync } from 'node:child_process'; import { randomBytes } from 'node:crypto'; import { fileURLToPath } from 'node:url';
import { serve } from '../static.mjs'; import { buildAdmin } from '../build.mjs';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), P = path.join(root, '.practice'), R = path.join(P, 'repo.git'), SITE = path.join(P, 'site'), GH = 'http://localhost:4191';
Object.assign(process.env, { GITHUB_CLIENT_ID: 'practice', GITHUB_CLIENT_SECRET: 'practice', GITHUB_WEB: GH, GITHUB_API: GH, SITE_CHECK: 'http://localhost:4192', PUBLISH_BRANCH: 'main', ADMIN_LOGINS: 'practice' });
// to see real numbers in the practice admin, put the Umami share address in .practice/stats.txt
try { process.env.UMAMI_SHARE = fs.readFileSync(path.join(P, 'stats.txt'), 'utf8').trim(); } catch {}
const env = { ...process.env, GIT_DIR: R, GIT_AUTHOR_NAME: 'Practice', GIT_AUTHOR_EMAIL: 'practice@example.com', GIT_COMMITTER_NAME: 'Practice', GIT_COMMITTER_EMAIL: 'practice@example.com', GIT_CONFIG_GLOBAL: '/dev/null' };
const git = (a, o = {}) => execFileSync('git', a, { maxBuffer: 1e9, ...o, env: { ...env, ...o.env } }), txt = (...a) => git(a).toString().trim();
if (process.argv.includes('--fresh')) fs.rmSync(P, { recursive: true, force: true });
if (!fs.existsSync(R)) { fs.mkdirSync(P, { recursive: true }); git(['init', '-q', '--bare', '-b', 'main', R]); const w = { GIT_WORK_TREE: root, GIT_INDEX_FILE: path.join(P, 'i') }; git(['add', 'content', 'src', 'build.mjs'], { env: w, cwd: root }); const at = JSON.parse(fs.readFileSync(path.join(root, 'content/site/site.json'), 'utf8')); at.filmsAt = 'http://localhost:4194'; const b = git(['hash-object', '-w', '--stdin'], { input: JSON.stringify(at, null, 2)+'\n' }).toString().trim(); git(['update-index', '--cacheinfo', `100644,${b},content/site/site.json`], { env: w, cwd: root });
  const t = git(['write-tree'], { env: w }).toString().trim(); git(['update-ref', 'refs/heads/main', txt('commit-tree', t, '-m', 'Practice copy')]); }

// the practice Netlify: takes the newest version, builds both sites
const bases = { main: 'http://localhost:4192', agency: 'http://localhost:4193' }; let busy = false, again = false;
const deploy = () => {
  if (busy) { again = true; return; } busy = true; const c = txt('rev-parse', 'refs/heads/main'); fs.mkdirSync(SITE, { recursive: true });
  fs.rmSync(path.join(SITE, 'content'), { recursive: true, force: true }); git(['read-tree', c], { env: { GIT_INDEX_FILE: path.join(P, 'd') } }); git(['checkout-index', '-a', '-f', `--prefix=${SITE}/`], { env: { GIT_INDEX_FILE: path.join(P, 'd'), GIT_WORK_TREE: SITE }, cwd: SITE });
  const s = spawn(process.execPath, ['-e', `import(${JSON.stringify('file://'+encodeURI(path.join(SITE, 'build.mjs')))}).then(m => m.build({ bases: ${JSON.stringify(bases)}, commit: ${JSON.stringify(c)} })).catch(e => { console.error(e.message); process.exit(1); })`], { stdio: 'inherit' });
  s.on('exit', k => { console.log(k ? 'The practice site was NOT updated' : `Practice site updated: ${txt('log', '-1', '--format=%s', c)}`); busy = false; if (again) { again = false; deploy(); } });
};
deploy();

// the practice GitHub: the same addresses and answers as the real one, for the calls the app makes
const codes = new Set(), keys = new Set(), tokens = new Map(), K = path.join(P, 'keys.json'); try { JSON.parse(fs.readFileSync(K)).forEach(k => keys.add(k)); } catch {}
const rnd = () => randomBytes(12).toString('hex'); export const sim = { life: 28800, fail: 0, slow: 0, who: 'practice' };
http.createServer(async (q, r) => {
  const u = new URL(q.url, GH), parts = []; for await (const c of q) parts.push(c); const raw = Buffer.concat(parts), body = raw.length ? JSON.parse(raw) : {}, H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  const send = (o, s = 200) => { r.writeHead(s, { ...H, 'content-type': 'application/json' }); r.end(JSON.stringify(o)); };
  try {
    if (q.method === 'OPTIONS') { r.writeHead(204, H); return r.end(); }
    if (u.pathname === '/sim') { Object.assign(sim, body); if (body.expire) tokens.clear(); return send(sim); }
    if (u.pathname === '/login/oauth/authorize') { const c = rnd(); codes.add(c); r.writeHead(302, { location: `${u.searchParams.get('redirect_uri')}?code=${c}&state=${u.searchParams.get('state')}` }); return r.end(); }
    if (u.pathname === '/login/oauth/access_token') { if (!(codes.delete(body.code) || keys.delete(body.refresh_token))) return send({ error: 'bad_refresh_token' }); const t = rnd(), k = rnd(); tokens.set(t, 1); keys.add(k); fs.writeFileSync(K, JSON.stringify([...keys])); return send({ access_token: t, expires_in: sim.life, refresh_token: k, refresh_token_expires_in: 15552000 }); }
    if (q.method === 'DELETE' && u.pathname === '/applications/practice/token') { if (q.headers.authorization !== 'Basic '+Buffer.from('practice:practice').toString('base64')) return send({}, 401); tokens.delete(body.access_token); r.writeHead(204, H); return r.end(); }
    if (!tokens.has((q.headers.authorization || '').replace('Bearer ', ''))) return send({ message: 'Bad credentials' }, 401);
    if (sim.slow) await new Promise(ok => setTimeout(ok, sim.slow)); if (sim.fail && q.method !== 'GET') { sim.fail--; return send({ message: 'Server Error' }, 502); }
    if (u.pathname === '/user') return send({ login: sim.who });
    const m = /^\/repos\/[^/]+\/[^/]+(?:\/git\/(ref|refs|commits|trees|blobs)(?:\/(.+))?)?$/.exec(u.pathname); if (!m) return send({ message: 'Not Found' }, 404);
    const [, kind, id] = m, get = q.method === 'GET';
    if (!kind) return send({ permissions: { push: true } });
    if (kind === 'ref' && get) return send({ object: { sha: txt('rev-parse', 'refs/'+id) } });
    if (kind === 'commits' && get) return send({ sha: id, tree: { sha: txt('rev-parse', id+'^{tree}') }, parents: txt('log', '-1', '--format=%P', id).split(' ').filter(Boolean).map(sha => ({ sha })) });
    if (kind === 'trees' && get) return send({ sha: id, truncated: false, tree: txt('ls-tree', '-r', '-l', id).split('\n').map(l => { const [a, p] = l.split('\t'), [mode, type, sha, size] = a.split(/ +/); return { path: p, mode, type, sha, size: +size }; }) });
    if (kind === 'blobs' && get) { const b = git(['cat-file', 'blob', id]); r.writeHead(200, { ...H, 'content-type': 'application/octet-stream' }); return r.end(b); }
    if (kind === 'blobs') return send({ sha: git(['hash-object', '-w', '--stdin'], { input: Buffer.from(body.content, body.encoding === 'base64' ? 'base64' : 'utf8') }).toString().trim() }, 201);
    if (kind === 'trees') { const x = { GIT_INDEX_FILE: path.join(P, 't'+rnd()) }; git(['read-tree', body.base_tree], { env: x }); git(['update-index', '--index-info'], { env: x, input: body.tree.map(t => t.sha ? `${t.mode} ${t.sha}\t${t.path}\n` : `0 ${'0'.repeat(40)}\t${t.path}\n`).join('') }); const sha = git(['write-tree'], { env: x }).toString().trim(); fs.rmSync(x.GIT_INDEX_FILE, { force: true }); return send({ sha }, 201); }
    if (kind === 'commits') return send({ sha: txt('commit-tree', body.tree, ...body.parents.flatMap(p => ['-p', p]), '-m', body.message) }, 201);
    if (kind === 'refs' && q.method === 'PATCH') { if (!body.force && spawnSync('git', ['merge-base', '--is-ancestor', 'refs/'+id, body.sha], { env }).status) return send({ message: 'Update is not a fast forward' }, 422); git(['update-ref', 'refs/'+id, body.sha]); deploy(); return send({ object: { sha: body.sha } }); }
    send({ message: 'Not Found' }, 404);
  } catch (e) { console.error(q.method, q.url, e.message.slice(0, 300)); send({ message: 'Server Error' }, 500); }
}).listen(4191, '127.0.0.1');

const adm = path.join(root, 'dist/admin'); const make = () => buildAdmin(adm, ' http://localhost:4191 http://localhost:4192 http://localhost:4193 http://localhost:4194'); make(); let t; fs.watch(path.join(root, 'admin/app'), () => { clearTimeout(t); t = setTimeout(make, 200); });
const api = (await import('./functions/api.mjs')).default;
const head = Object.fromEntries(fs.readFileSync(path.join(adm, '_headers'), 'utf8').split('\n').filter(l => l.startsWith('  ')).map(l => l.trim().split(/: (.*)/s).slice(0, 2)));
serve(adm, 4190, { extra: head, first: async (q, r) => { if (!q.url.startsWith('/api/')) return false; const a = await api(new Request('http://localhost:4190'+q.url, { method: q.method, headers: q.headers })); r.writeHead(a.status, { ...Object.fromEntries(a.headers), 'set-cookie': a.headers.getSetCookie() }); r.end(Buffer.from(await a.arrayBuffer())); return true; } });
serve(path.join(SITE, 'dist/main'), 4192, { extra: { 'access-control-allow-origin': '*' } }); serve(path.join(SITE, 'dist/agency'), 4193, { extra: { 'access-control-allow-origin': '*' } });
// the practice Cloudflare: the real film code, with storage on this computer
const WR = path.join(root, 'cloud/node_modules/.bin/wrangler'); if (fs.existsSync(WR)) { const c = spawn(WR, ['dev', '--local', '--port', '4194', '--ip', '127.0.0.1', '--show-interactive-dev-session=false', '--persist-to', path.join(P, 'films'), '--var', 'OWNER:practice', '--var', 'ADMIN:http://localhost:4190', '--var', 'GITHUB_API:'+GH], { cwd: path.join(root, 'cloud'), stdio: ['ignore', 'inherit', 'inherit'], env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' } }); process.on('exit', () => c.kill()); ['SIGINT', 'SIGTERM'].forEach(x => process.on(x, () => process.exit())); } else console.log('Full films are off in practice: Wrangler is not installed in the cloud folder');
console.log('VZN.EAD Admin, practice: http://localhost:4190');
