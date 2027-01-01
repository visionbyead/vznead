// Talks to GitHub: reads the site's content, and saves changes as one commit. Nothing is ever overwritten silently.
window.gh = (() => {
  let auth = null, going = null; const err = (code, m) => Object.assign(Error(m || code), { code });
  const sign = async () => {
    let r; try { const ask = () => fetch('/api/token', { method: 'POST' }); /* two open tabs take turns, or one would sign the other out */ r = await (navigator.locks ? navigator.locks.request('vzn-token', ask) : ask()); } catch { throw err('offline', 'No internet'); }
    const j = await r.json().catch(() => ({})); if (r.status === 401) throw err('signin', 'Sign in to publish'); if (r.status === 503 || j.error === 'setup') throw err('setup', 'Sign-in is not set up yet'); if (!r.ok || !j.token) throw err('server', 'GitHub did not answer. Try again in a minute');
    return auth = { ...j, until: Date.now()+j.seconds*1000 };
  };
  // only one tab asks for a new key at a time
  const ready = () => auth && auth.until > Date.now()+60000 ? Promise.resolve(auth) : going ||= (navigator.locks ? navigator.locks.request('vzn-key', sign) : sign()).finally(() => going = null);
  const call = async (p, { method = 'GET', body, raw } = {}, again = true) => {
    const a = await ready(); let r; try { r = await fetch(`${a.api}/repos/${a.repo}${p}`, { method, cache: 'no-store', headers: { authorization: 'Bearer '+a.token, accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json' }, body: body && JSON.stringify(body) }); } catch { throw err('offline', 'The internet dropped'); }
    if (r.status === 401 && again) { auth = null; return call(p, { method, body, raw }, false); }
    if (r.status >= 500 && again) { await new Promise(ok => setTimeout(ok, 1200)); return call(p, { method, body, raw }, false); }
    if (!r.ok) throw err(r.status === 401 ? 'signin' : r.status === 403 || r.status === 404 ? 'access' : r.status === 422 || r.status === 409 ? 'moved' : 'server', r.status === 403 || r.status === 404 ? 'This GitHub account cannot change the site' : 'GitHub did not answer. Try again in a minute');
    return raw ? r.blob() : r.json();
  };
  const b64 = blob => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result.split(',')[1] || ''); f.onerror = no; f.readAsDataURL(blob); });
  const many = async (list, n, f) => { const q = list.map((x, i) => [x, i]), o = []; await Promise.all(Array.from({ length: n }, async () => { let k; while (k = q.shift()) o[k[1]] = await f(k[0]); })); return o; };
  const C = 'content/';
  const blob = sha => call('/git/blobs/'+sha, { raw: true });
  const allowed = async () => { const r = await call(''); if (!r.permissions || !r.permissions.push) throw err('access', 'This GitHub account cannot change the site'); };
  // the newest content: a list of files, and the words of every project
  const pull = async old => {
    const a = await ready(), head = (await call('/git/ref/heads/'+a.branch)).object.sha; if (old && old.head === head && old.repo === a.repo) return old;
    const tree = (await call('/git/commits/'+head)).tree.sha, t = await call(`/git/trees/${tree}?recursive=1`), files = {}; for (const f of t.tree) if (f.type === 'blob' && f.path.startsWith(C)) files[f.path.slice(C.length)] = f.sha;
    if (!files['site/site.json']) throw err('empty', 'The new website is not on GitHub yet'); const was = new Map(Object.entries((old && old.projects) || {}).map(([id, p]) => [p.sha, p.j]));
    const ids = Object.keys(files).filter(f => /^projects\/[^/]+\/project\.json$/.test(f)), projects = {};
    await many(ids, 6, async f => { const sha = files[f]; projects[f.split('/')[1]] = { sha, j: was.get(sha) || JSON.parse(await (await blob(sha)).text()) }; });
    const s = files['site/site.json']; return { head, tree, repo: a.repo, files, projects, site: old && old.files && old.files['site/site.json'] === s ? old.site : JSON.parse(await (await blob(s)).text()) };
  };
  // make(newest content) says what to change: { put: { path: Blob or text }, del: [paths] }. If someone saved in between, it starts again from the newest
  const sent = new WeakMap();
  const save = async (message, make, step = () => {}) => {
    for (let n = 0; n < 4; n++) {
      const a = await ready(), now = await pull(null), { put, del = [] } = await make(now), paths = Object.keys(put); let k = 0;
      const shas = await many(paths, 3, async p => { const v = put[p], b = v instanceof Blob ? v : new Blob([v]); let sha = sent.get(b); if (!sha) { sha = (await call('/git/blobs', { method: 'POST', body: { content: await b64(b), encoding: 'base64' } })).sha; sent.set(b, sha); } step(++k/paths.length); return sha; });
      const tree = [...paths.map((p, i) => ({ path: C+p, mode: '100644', type: 'blob', sha: shas[i] })), ...del.filter(p => now.files[p] && !put[p]).map(p => ({ path: C+p, mode: '100644', type: 'blob', sha: null }))];
      if (!tree.length) return { head: now.head, same: true };
      const t = await call('/git/trees', { method: 'POST', body: { base_tree: now.tree, tree } }); if (t.sha === now.tree) return { head: now.head, same: true };
      const c = await call('/git/commits', { method: 'POST', body: { message, tree: t.sha, parents: [now.head] } });
      try { await call('/git/refs/heads/'+a.branch, { method: 'PATCH', body: { sha: c.sha, force: false } }); return { head: c.sha, was: now.head, wasTree: now.tree }; } catch (e) { if (e.code !== 'moved') throw e; }
    }
    throw err('server', 'The site kept changing while saving. Try again');
  };
  // puts the site back as it was, as a new commit, but only if nothing came after
  const undo = async r => { const a = await ready(); if ((await call('/git/ref/heads/'+a.branch)).object.sha !== r.head) throw err('later', 'Something newer was published after this, so it cannot be undone here'); const c = await call('/git/commits', { method: 'POST', body: { message: 'Undo the last change, from VZN.EAD Admin', tree: r.wasTree, parents: [r.head] } }); await call('/git/refs/heads/'+a.branch, { method: 'PATCH', body: { sha: c.sha, force: false } }); return c.sha; };
  // the sites say which version they are, so this knows when yours is really live. Only the sites that changed are built
  const live = async (head, since, stop, need = ['main']) => { const a = await ready(), at = { main: a.site, agency: a.site.includes('localhost') ? 'http://localhost:4193' : 'https://agency.visionbyead.com' }, left = new Set(need); let first = 0;
    for (const t0 = Date.now(); Date.now()-t0 < 9e5 && !stop();) { for (const s of [...left]) try { const v = await (await fetch(at[s]+'/version.json?'+Date.now(), { cache: 'no-store' })).json(); if (v.commit === head || v.at > since+6e5) { left.delete(s); first ||= Date.now(); } } catch {} if (!left.size || first && Date.now()-first > 18e4) return true; await new Promise(ok => setTimeout(ok, a.site.includes('localhost') ? 700 : 5000)); } return false; };
  const still = async (id, ig) => { await ready(); let r; try { r = await fetch('/api/still?id='+id+(ig ? '&from=instagram' : '')); } catch { throw err('offline', 'The internet dropped'); } if (!r.ok) throw err('still', ig ? 'Instagram did not give a picture for that post. Add one below' : 'YouTube has no picture for that video yet. Add a still'); return r.blob(); };
  const title = async id => { await ready(); const r = await fetch('/api/title?id='+id); return r.ok ? (await r.json()).title || '' : ''; };
  // full films go to Cloudflare, in parts, so a weak connection only repeats one part. The limits are checked there, before anything is sent
  const WHY = { full: 'The video storage is full, so this was not sent. Nothing was lost', month: 'You have reached this month’s limit for new videos. It starts again next month', big: 'This video is over 300 MB. Put it on YouTube and paste the link', signin: 'Cloudflare did not accept your sign-in. Sign out of the admin, sign in again, then try again' };
  const cloud = async (at, p, o = {}, again = 2) => { const a = await ready(); let r; try { r = await fetch(`${at}/admin/${p}`, { cache: 'no-store', ...o, headers: { authorization: 'Bearer '+a.token } }); } catch { if (again) { await new Promise(ok => setTimeout(ok, 1500)); return cloud(at, p, o, again-1); } throw err('offline', 'The internet dropped'); }
    if (r.status === 401 && again) { auth = null; return cloud(at, p, o, 0); } if (r.status === 500 && again) { await new Promise(ok => setTimeout(ok, 1500)); return cloud(at, p, o, again-1); } const j = await r.json().catch(() => ({})); if (!r.ok) throw err(j.error === 'signin' ? 'films' : j.error || 'films', WHY[j.error] || 'Cloudflare did not answer. Try again in a minute'); return j; };
  const room = at => cloud(at, 'usage');
  const film = async (at, name, blob, step = () => {}) => {
    const q = `name=${name}`, { id } = await cloud(at, `start?${q}&size=${blob.size}`, { method: 'POST' }, 0), PART = 6e6, n = Math.ceil(blob.size/PART), u = `${q}&id=${encodeURIComponent(id)}`; let k = 0;
    try { const parts = await many(Array.from({ length: n }, (_, i) => i), 3, async i => { const p = await cloud(at, `part?${u}&n=${i+1}`, { method: 'PUT', body: blob.slice(i*PART, (i+1)*PART) }); step(++k/n); return p; }); return await cloud(at, `done?${u}`, { method: 'POST', body: JSON.stringify(parts) }, 0); } catch (e) { cloud(at, `stop?${u}`, { method: 'POST' }, 0).catch(() => {}); throw e; } };
  const drop = async (at, name) => { try { return (await cloud(at, `delete?name=${name}`, { method: 'POST' })).usage; } catch (e) { if (e.code === 'gone') return room(at); throw e; } };
  return { room, film, drop, ready, allowed, pull, save, undo, live, blob, still, title, out: async () => { auth = null; await fetch('/api/logout', { method: 'POST' }); }, get site() { return auth && auth.site; }, get stats() { return auth && auth.stats; } };
})();
