// The site preview: makes both sites right here, with everything you have not sent yet, using the same code that makes the real ones (pages.js).
// sw.js hands the pages to the frame under /preview/. Nothing is sent anywhere.
window.sitePreview = (() => {
  // pictures made for a preview are kept, so the next preview, and the update itself, do not make them again
  const made = new WeakMap(), pic = window.picture, yt = new Map(), still = window.gh.still;
  window.picture = (src, max, o = {}) => { if (!(src instanceof Blob)) return pic(src, max, o); const k = JSON.stringify([max, o]), m = made.get(src) || made.set(src, new Map()).get(src); if (!m.has(k)) { const p = pic(src, max, o); m.set(k, p); p.catch(() => m.delete(k)); } return m.get(k); };
  window.gh.still = (id, ig) => { const k = (ig ? 'ig:' : '')+id; if (!yt.has(k)) { const p = still(id, ig); yt.set(k, p); p.catch(() => yt.delete(k)); } return yt.get(k); };

  // every open admin tab has its own address for previews, so two tabs never mix
  const ME = '/preview/'+Math.random().toString(36).slice(2, 10);
  let box = null, html = new Map(), fresh = new Map(), films = new Map(), ver = 0, mod = null, sizes = null, csp = '';
  // files already on the site stay on this computer after the first look
  const kept = async p => { await media(p, mime(p)); return fetchBlob(p); };
  const some = async (l, n, f) => { const q = [...l]; await Promise.all(Array.from({ length: n }, async () => { while (q.length) await f(q.shift()); })); };
  const make = async step => {
    mod ||= await import('/pages.js'); sizes ||= new Map(Object.entries(await (await fetch('sizes.json')).json()));
    const now = { ...S, files: { ...S.files }, projects: { ...S.projects }, site: clone(S.site) }, F = new Map(), V = new Map(), l = [...W.values()].filter(x => !checks(x).some(c => c[0])), known = new Map(), v = ++ver; let k = 0;
    for (const x of l) {
      step(k++/(l.length+2)); const c = await compile(x, now), P = `projects/${c.id}/`, j = JSON.parse(c.put[P+'project.json']);
      for (const [p, b] of Object.entries(c.put)) { now.files[p] = 'new'; F.set(p, b); } for (const p of c.del) delete now.files[p];
      x.films.forEach((f, i) => { if (f.blob) { const u = `${ME}/film/${v}-${V.size}.mp4`; V.set(u, f.blob); j.films[i].at = u; } }); now.projects[c.id] = { sha: '', j };
    }
    if (home) { now.site = mergeHome(now.site, home); for (const [p, b] of Object.entries(home.blobs)) { now.files[p] = 'new'; F.set(p, b); } }
    step(l.length/(l.length+2));
    const { projects } = mod.prepare(now.site, Object.entries(now.projects).map(([id, p]) => ({ id, ...p.j }))), bases = { main: ME+'/main', agency: ME+'/agency' }, want = new Set(), H = new Map();
    const at0 = p => now.files[p] ? `${ME}/media/${F.has(p) ? 'n'+v : now.files[p]}/${p}` : '', size = p => known.get(p) || !F.has(p) && sizes.get(now.files[p]) || (want.add(p), [16, 9]), asset = n => ({ 'style.css': '/site.css', 'client.js': '/site.js' })[n] || '/'+n;
    const grab = async p => F.get(p) || kept(p);
    // once to see which files it needs the size of, and again when they are all known
    for (let n = 0; n < 5; n++) { want.clear(); H.clear(); for (const s of ['main', 'agency']) for (const p of mod.pages({ which: s, site: now.site, projects, bases, media: at0, asset, has: p => !!now.files[p], size, local: true })) H.set(`${ME}/${s}${p.url}`, p.html.replace(/(<a\b[^>]*?\shref=")\/(?!\/|preview\/)/g, `$1${ME}/${s}/`).replace(/<script>[\s\S]*?<\/script>/g, '').replace('<script src="/mosaic.js"', '<script src="/preview-page.js" defer></script><script src="/mosaic.js"')); if (!want.size) break; await some(want, 6, async p => { const z = mod.measure(new Uint8Array(await (await grab(p)).arrayBuffer())); known.set(p, z); if (!F.has(p)) sizes.set(now.files[p], z); }); }
    // the pages may only run our own code, and cannot send anything
    const at = now.site.filmsAt ? ' '+new URL(now.site.filmsAt).origin : ''; csp = `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob: https://i.ytimg.com; media-src 'self'${at}; connect-src 'self'; frame-src https://www.youtube-nocookie.com https://www.instagram.com; form-action 'none'; base-uri 'none'; frame-ancestors 'self'`;
    html = H; fresh = F; films = V; return l.length;
  };
  const answer = async p => {
    if (!box || !p.startsWith(ME+'/')) return null; let m; const r = p.slice(ME.length); if (films.has(p)) return { blob: films.get(p), type: 'video/mp4' };
    if (m = /^\/media\/[^/]+\/(.+)$/.exec(r)) { const b = fresh.get(m[1]) || S.files[m[1]] && await kept(m[1]); return b ? { blob: b, type: m[1].endsWith('.jpg') ? 'image/jpeg' : mime(m[1]) } : null; }
    const s = /^\/(main|agency)\//.exec(r+'/'); if (!s) return null; const t = html.get(p) || html.get(p+'/'); return { html: t || html.get(`${ME}/${s[1]}/404`), csp, status: t ? 200 : 404 };
  };
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.preview) answer(e.data.preview).catch(() => null).then(r => e.ports[0].postMessage(r)); });

  const close = () => { if (box) box.close(); };
  const open = async (to = '/main/') => {
    if (box) return; let at = ME+to; if (!navigator.serviceWorker || !navigator.serviceWorker.controller) return say('Refresh this page once, then open the preview.');
    const b = box = document.createElement('dialog'), seg = (k, n, a) => `<div class="seg" role="group" aria-label="${n}">${a.map(([v, t]) => `<button data-${k}="${v}" aria-pressed="false">${t}</button>`).join('')}</div>`; let wide = innerWidth > 780, f = null; b.id = 'pvw'; b.setAttribute('aria-label', 'Site preview');
    b.innerHTML = `<div class="pvb"><div><b>Preview</b><span>Only you can see this. Nothing has been sent.</span></div>${seg('site', 'Site', [['main', 'Main site'], ['agency', 'Agency']])}${seg('wide', 'Screen', [['1', 'Computer'], ['', 'Phone']])}<span class="go">${pending().n && !busy ? '<button class="b" data-up>Update the site</button>' : ''}<button class="b q" data-x>Close</button></span></div><div class="pvf"><div class="pvl"><p role="status">Putting your preview together</p><progress max="1" value="0"></progress></div></div>`;
    const q = s => b.querySelector(s), mark = () => { let s = at.split('/')[3]; try { s = f.contentWindow.location.pathname.split('/')[3] || s; } catch {} b.querySelectorAll('[data-site]').forEach(x => x.setAttribute('aria-pressed', x.dataset.site === s)); b.querySelectorAll('[data-wide]').forEach(x => x.setAttribute('aria-pressed', !!x.dataset.wide === wide)); q('.pvf').classList.toggle('ph', !wide); };
    b.onclick = e => { const t = e.target.closest('button'); if (!t) return; if ('x' in t.dataset) close(); else if ('up' in t.dataset) { close(); act('update'); } else if (!f) { if (t.dataset.site) at = `${ME}/${t.dataset.site}/`; if ('wide' in t.dataset) wide = !!t.dataset.wide; mark(); } else if (t.dataset.site) f.contentWindow.location.href = `${ME}/${t.dataset.site}/`; else if ('wide' in t.dataset && !!t.dataset.wide !== wide) { wide = !!t.dataset.wide; mark(); f.contentWindow.location.reload(); } };
    b.onclose = () => { box = null; films = new Map(); b.remove(); }; document.body.append(b); b.showModal(); mark();
    try { await make(p => { const m = q('progress'); if (m) m.value = p; }); if (box !== b) return; if (!html.has(at)) at = `${ME}/${at.split('/')[3]}/`; f = document.createElement('iframe'); f.title = 'Your site with your changes'; f.allow = 'autoplay; fullscreen; encrypted-media'; f.onload = mark; f.src = at; q('.pvf').replaceChildren(f); }
    catch (e) { if (box === b) q('.pvl').innerHTML = `<p role="alert">${esc(e.code === 'signin' ? 'Sign in first, then open the preview.' : e.code === 'offline' || !online() ? 'Some pictures are not on this computer yet. Open the preview when you are online.' : 'The preview could not be made. '+(e.message || ''))}</p>`; }
  };
  return { open, close };
})();
