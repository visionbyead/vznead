// Everything that moves or reacts on the page. The pages themselves are plain HTML and work without this file.
const $ = id => document.getElementById(id), app = $('app'), ov = $('ov'), root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, phone = innerWidth < 700, playing = () => ov.classList.contains('on');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const I = (d, f) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" ${f ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"'}>${d}</svg>`;
const IC = { back: I('<path d="M19 12H5m6-6-6 6 6 6"/>'), play: I('<path d="M7 4.5v15l12.5-7.5z"/>', 1), pause: I('<path d="M6.5 5h4v14h-4zm7 0h4v14h-4z"/>', 1), vol: I('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/>'), mute: I('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5m0-5-5 5"/>'), full: I('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>'), filter: I('<path d="M4 7h16M7 12h10M10 17h4"/>'), ig: I('<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17" cy="7" r=".6" fill="currentColor"/>') };

// loader: the small logo fills once per visit. It waits for the lettering and the first picture, never for videos
if (root.classList.contains('ld')) {
  const el = $('load'), fill = el.querySelector('i'), t0 = performance.now(), img = app.querySelector('img'); let p = 0, loaded = false, gone = false;
  try { sessionStorage.vznMet = 1; } catch {}
  Promise.all([document.fonts.ready, img ? img.decode().catch(() => {}) : 0]).then(() => loaded = true); setTimeout(() => loaded = true, 2500);
  const leave = () => { if (gone) return; gone = true; el.style.visibility = 'visible'; el.classList.add('out'); root.classList.remove('ld'); setTimeout(() => el.remove(), 600); };
  el.onclick = leave;
  const tick = now => { if (gone) return; const k = Math.min(1, (now-t0)/1000), e = k*k*(3-2*k), goal = loaded ? e : Math.min(.85, e); p = calm ? goal : p+(goal-p)*.2; fill.style.clipPath = `inset(0 ${(1-p)*100}% 0 0)`; if (p > .995) { fill.style.clipPath = 'none'; setTimeout(leave, 180); } else requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}

let last = null, idle, live = null;
let api; const yt = () => api || (api = new Promise((ok, no) => { if (window.YT && YT.Player) return ok(YT); window.onYouTubeIframeAPIReady = () => ok(YT); const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { api = null; no(); }; document.head.append(s); }));
const close = () => {
  if (!ov.classList.contains('on')) return;
  if (document.fullscreenElement) document.exitFullscreen();
  if (live) live.end(); live = null; ov.classList.remove('on', 'idle'); ov.innerHTML = ''; ov.onpointermove = null; document.body.style.overflow = ''; clearTimeout(idle);
  if (last && last.isConnected) last.focus({ preventScroll: true });
};
// what visitors do, for the numbers in Umami. Never what they type
const count = (what, data) => { try { if (window.umami) umami.track(what, { site: document.body.classList.contains('ag') ? 'Agency' : 'Main', ...data }); } catch {} };
const player = (src, name, poster) => {
  close(); last = document.activeElement; const tube = !/\.mp4(\?|$)/.test(src);
  ov.innerHTML = `<div class="st">${tube?'<div id="yp"></div>':`<video class="fx" src="${src}" playsinline></video>`}</div>${poster?`<img class="fx po" src="${poster}" alt="">`:''}<button class="hit" aria-label="Play or pause" tabindex="-1"></button><button class="gl dk x">${IC.back}Close</button><div class="gl dk br"><button class="pp" aria-label="Play">${IC.play}</button><span class="lab">${esc(name)}</span><input type="range" min="0" max="1000" value="0" aria-label="Position"><span class="tm">0:00</span><button class="mu" aria-label="Sound">${IC.vol}</button><button class="fu" aria-label="Full screen">${IC.full}</button></div>`;
  ov.classList.add('on'); document.body.style.overflow = 'hidden';
  const q = s => ov.querySelector(s), pp = q('.pp'), r = q('input'), po = q('.po'); let A = null, gone = false, drag = false;
  const f = t => `${t/60|0}:${String(t%60|0).padStart(2,'0')}`;
  const state = on => { pp.innerHTML = on ? IC.pause : IC.play; pp.setAttribute('aria-label', on ? 'Pause' : 'Play'); if (!on) ov.classList.remove('idle'); else wake(); };
  const toggle = () => A && (A.on() ? A.pause() : A.play());
  const wake = () => { ov.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => A && A.on() && ov.classList.add('idle'), 2500); };
  const tk = setInterval(() => { if (!A) return; const d = A.dur(); if (d && !drag) { r.value = A.cur()/d*1000; q('.tm').textContent = f(A.cur())+' / '+f(d); } }, 200);
  const skip = s => A && A.seek(Math.max(0, Math.min(A.dur()-.1, A.cur()+s)));
  live = { end: () => { gone = true; clearInterval(tk); if (A && A.kill) A.kill(); }, toggle, skip };
  q('.x').onclick = close; pp.onclick = q('.hit').onclick = toggle; ov.onpointermove = wake;
  r.oninput = () => { drag = true; if (A && A.dur()) A.seek(r.value/1000*A.dur()); }; r.onchange = () => drag = false;
  q('.mu').onclick = () => { if (A) q('.mu').innerHTML = A.mute() ? IC.mute : IC.vol; };
  q('.fu').onclick = () => document.fullscreenElement ? document.exitFullscreen() : ov.requestFullscreen && ov.requestFullscreen().catch(() => {});
  q('.x').focus();
  const bad = () => { if (gone) return; const e = document.createElement('a'); e.className = 'gl dk er'; e.href = tube ? 'https://youtu.be/'+src : src; e.target = '_blank'; e.rel = 'noopener'; e.textContent = tube ? 'This film didn’t load. Watch it on YouTube' : 'This film didn’t load. Open it on its own'; ov.append(e); };
  if (!tube) {
    const v = q('video'); A = { on: () => !v.paused, play: () => v.play(), pause: () => v.pause(), cur: () => v.currentTime, dur: () => v.duration, seek: t => v.currentTime = t, mute: () => v.muted = !v.muted };
    v.onplay = () => { if (po) po.classList.add('off'); state(true); }; v.onpause = () => state(false); v.onerror = bad; v.play().catch(() => state(false)); return;
  }
  yt().then(Y => {
    if (gone) return;
    let want = true; // what the viewer last asked for; YouTube's own state lags while it buffers
    const y = new Y.Player('yp', { host: 'https://www.youtube-nocookie.com', videoId: src, width: '100%', height: '100%', playerVars: { autoplay: 1, controls: 0, disablekb: 1, fs: 0, rel: 0, playsinline: 1, iv_load_policy: 3, origin: location.origin }, events: {
      onReady: () => { if (gone) return; let m = false; A = { on: () => want, play: () => { want = true; y.playVideo(); state(true); }, pause: () => { want = false; y.pauseVideo(); state(false); }, cur: () => y.getCurrentTime(), dur: () => y.getDuration(), seek: t => y.seekTo(t, true), mute: () => { m = !m; m ? y.mute() : y.unMute(); return m; }, kill: () => y.destroy() }; y.playVideo(); },
      onStateChange: e => { if (gone) return; if (e.data === 0) { want = false; y.seekTo(0); y.pauseVideo(); if (po) po.classList.remove('off'); state(false); } else if (e.data === 1) { if (!want) return y.pauseVideo(); if (po) po.classList.add('off'); state(true); } else if (e.data === 2 && !want) state(false); }, onError: bad } });
  }, bad);
};

// bend the edge of key glass pieces in Chromium; other browsers keep the soft blur
const liquid = () => {
  document.querySelectorAll('.lqf').forEach(e => e.remove());
  if (!window.chrome) return;
  document.querySelectorAll('.lq').forEach((e, n) => {
    const w = e.offsetWidth, h = e.offsetHeight;
    if (!w) return;
    const R = Math.min(parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0, w/2, h/2), E = Math.min(24, h*.34);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'), d = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let X = 0; X < w; X++) {
      const x = X+.5-w/2, Y = y+.5-h/2, ax = Math.abs(x)-w/2+R, ay = Math.abs(Y)-h/2+R;
      let nx = 0, ny = 0, s;
      if (ax > 0 && ay > 0) { const l = Math.hypot(ax, ay) || 1; s = R-l; nx = ax/l; ny = ay/l; }
      else if (ax > ay) { s = R-ax; nx = 1; } else { s = R-ay; ny = 1; }
      const k = s < E ? Math.pow(1-Math.max(0, s)/E, 2) : 0, o = (y*w+X)*4;
      d.data[o] = 128-127*k*nx*Math.sign(x); d.data[o+1] = 128-127*k*ny*Math.sign(Y); d.data[o+2] = 128; d.data[o+3] = 255;
    }
    g.putImageData(d, 0, 0);
    const q = document.createElement('div'); q.className = 'lqf';
    q.innerHTML = `<svg width="0" height="0" style="position:absolute"><filter id="q${n}" color-interpolation-filters="sRGB" filterUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}"><feGaussianBlur in="SourceGraphic" stdDeviation="4" result="b"/><feImage href="${c.toDataURL()}" x="0" y="0" width="${w}" height="${h}" result="m"/><feDisplacementMap in="b" in2="m" scale="50" xChannelSelector="R" yChannelSelector="G"/></filter></svg>`;
    document.body.append(q); e.style.backdropFilter = `url(#q${n})`;
  });
};

// social reels: our own upright player, silent here. With an Instagram link it can send people to the version with sound.
// Videos that only live on Instagram (ig:...) play in the same player, in Instagram's own frame, which is only loaded when someone opens it
const reelPlayer = btn => {
  close(); last = document.activeElement; const id = b => b.dataset.reelp || b.dataset.play, all = new Map(); app.querySelectorAll('.E [data-reelp],.E [data-play^="ig:"],.fm [data-play^="ig:"],[data-play^="ig:"]').forEach(b => all.has(id(b)) || all.set(id(b), b.dataset)); const a = [...all.values()]; let i = [...all.keys()].indexOf(id(btn));
  ov.innerHTML = `<button class="gl dk x">${IC.back}Close</button><div class="rp"><button class="gl dk rn" data-s="-1" aria-label="Previous">${IC.back}</button><div class="rs"><video playsinline muted loop></video><button class="hit" aria-label="Play or pause"></button><div class="rb"><i></i></div></div><button class="gl dk rn nx" data-s="1" aria-label="Next">${IC.back}</button><div class="ri"><h3></h3><p></p><a class="b k ig" target="_blank" rel="noopener">${IC.ig}Watch with sound</a></div></div>`;
  ov.classList.add('on'); document.body.style.overflow = 'hidden'; const q = s => ov.querySelector(s); let v;
  const fr = q('.rs').innerHTML; let vid = true;
  const show = () => { const g = /^ig:([\w-]+)(:away)?/.exec(a[i].play || ''); q('.rs').classList.toggle('igf', !!g && !g[2]); if (g) q('.rs').classList.remove('sw');
    if (g) { vid = false; const to = `https://www.instagram.com/p/${g[1]}/`; q('.rs').innerHTML = g[2] ? `<a class="iga" href="${to}" target="_blank" rel="noopener" aria-label="Watch ${esc(a[i].name)} on Instagram"><img src="${esc(a[i].poster)}" alt=""><span class="gl dk">${IC.ig}Watch on Instagram</span></a>` : `<iframe src="https://www.instagram.com/p/${g[1]}/embed/" title="${esc(a[i].name)}, on Instagram" allow="autoplay; encrypted-media; fullscreen" allowfullscreen></iframe>`; q('.ri h3').textContent = a[i].name; q('.ri p').textContent = a.length > 1 ? `${i+1} of ${a.length}` : ''; q('.ig').hidden = !!g[2]; q('.ig').href = to; q('.ig').lastChild.textContent = 'Open on Instagram'; return; }
    if (!vid) { vid = true; q('.rs').innerHTML = fr; wire(); } q('.ig').lastChild.textContent = 'Watch with sound'; q('.rs').style.setProperty('--a', a[i].a || .5625); q('.rs').classList.toggle('sw', a[i].a > 1); v.src = a[i].reelp; v.play().catch(() => {}); q('.ri h3').textContent = a[i].name; q('.ri p').textContent = `${a[i].t}, ${i+1} of ${a.length}`; q('.ig').hidden = !a[i].ig; if (a[i].ig) q('.ig').href = a[i].ig; };
  const go = s => { i = (i+s+a.length)%a.length; show(); };
  ov.querySelectorAll('.rn').forEach(b => { b.onclick = () => go(+b.dataset.s); b.style.visibility = a.length > 1 ? '' : 'hidden'; });
  live = { end: () => {}, toggle: () => vid && (v.paused ? v.play() : v.pause()), skip: s => go(Math.sign(s)) };
  const wire = () => { v = q('.rs video'); const pb = q('.rb i'); v.ontimeupdate = () => pb.style.width = v.currentTime/v.duration*100+'%'; q('.hit').onclick = live.toggle; };
  wire(); q('.x').onclick = close; show(); q('.x').focus();
};

// graphic design: the picture, large
const viewer = btn => {
  close(); last = document.activeElement; const a = [...app.querySelectorAll('[data-view]')]; let i = a.indexOf(btn);
  ov.innerHTML = `<button class="gl dk x">${IC.back}Close</button><img class="big" alt=""><button class="gl dk rn vl" data-s="-1" aria-label="Previous">${IC.back}</button><button class="gl dk rn nx vr" data-s="1" aria-label="Next">${IC.back}</button>`;
  ov.classList.add('on'); document.body.style.overflow = 'hidden'; const q = s => ov.querySelector(s);
  const go = s => { i = (i+s+a.length)%a.length; q('.big').src = a[i].dataset.view; q('.big').alt = a[i].dataset.name; };
  ov.querySelectorAll('.rn').forEach(b => { b.onclick = () => go(+b.dataset.s); b.hidden = a.length < 2; });
  live = { end: () => {}, toggle: () => {}, skip: s => go(Math.sign(s)) }; q('.x').onclick = close; go(0); q('.x').focus();
};

// the reel on YouTube as the hero background: silent, looping, fades in over the still once it is really playing
const yb = app.querySelector('.yb');
if (yb && !calm) yt().then(Y => { const id = yb.dataset.yt, y = new Y.Player('yb', { host: 'https://www.youtube-nocookie.com', videoId: id, playerVars: { autoplay: 1, mute: 1, controls: 0, disablekb: 1, loop: 1, playlist: id, playsinline: 1, rel: 0, iv_load_policy: 3, origin: location.origin }, events: {
  onReady: () => { y.mute(); y.playVideo(); new IntersectionObserver(([e]) => e.isIntersecting && !playing() ? y.playVideo() : y.pauseVideo()).observe(app.querySelector('.hero')); },
  onStateChange: e => { if (e.data === 1) setTimeout(() => yb.classList.add('on'), 400); } } }); }, () => {});

// moving thumbnails, clips that play while you can see them, and the glass logo (heavy, so it is fetched last)
app.querySelectorAll('[data-vs]').forEach(e => { if (phone) e.dataset.v = e.dataset.vs; });
if (window.dither) window.dither(app, { calm, paused: playing });
const lz = new IntersectionObserver(es => es.forEach(e => { const v = e.target; if (e.isIntersecting) { if (!v.src) v.src = v.dataset.lazy; if (calm) v.controls = true; else v.play().catch(() => {}); } else v.pause(); }), { rootMargin: '150px' });
app.querySelectorAll('[data-lazy]').forEach(v => lz.observe(v));
// clips in Selects, and the one behind the glass logo, never stop while you can see them
setInterval(() => { if (calm || document.hidden || playing()) return; app.querySelectorAll('video[data-lazy]').forEach(v => { if (!v.src) return; const r = v.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) window.keepPlaying(v); }); }, 500);
const script = s => new Promise((ok, no) => { const e = document.createElement('script'); e.src = s; e.onload = ok; e.onerror = no; document.head.append(e); });
const gc = $('gc');
if (gc) { const go = () => script(document.body.dataset.three).then(() => script(document.body.dataset.hero)).then(() => window.glassHero(gc, { mode: 'reel', clip: phone ? gc.dataset.clipS : gc.dataset.clip, still: gc.dataset.still, behind: !!yb, calm, at: () => ({ x: 0, y: .11, s: 1 }), paused: playing })).catch(() => gc.remove()); document.readyState === 'complete' ? go() : addEventListener('load', go); }
liquid(); let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(liquid, 250); });

// portfolio filters: type and role work together, and the choice stays in the address so Back keeps it
const flt = $('flt');
if (flt) {
  const grid = $('grid'), cards = [...grid.querySelectorAll('.th')], T = flt.dataset.types.split('|'), R = flt.dataset.roles.split('|'), u = new URLSearchParams(location.search); let fo = false;
  const now = { Type: T.includes(u.get('type')) ? u.get('type') : 'All', Role: R.includes(u.get('role')) ? u.get('role') : 'All' };
  const hit = (c, t, r) => (t === 'All' || c.dataset.type === t) && (r === 'All' || c.dataset.roles.split('|').includes(r)), count = (t, r) => cards.filter(c => hit(c, t, r)).length;
  const pills = (k, a, n) => `<div class="fl"><span class="s">${k}</span><div class="ch" role="group" aria-label="${k}">${['All', ...a].map(v => `<button type="button" data-f="${k}" data-v="${esc(v)}" aria-pressed="${v === now[k]}" ${n(v) ? '' : 'disabled'}>${esc(v)}</button>`).join('')}</div></div>`;
  const draw = () => { const on = Object.entries(now).filter(x => x[1] !== 'All'), n = count(now.Type, now.Role);
    flt.innerHTML = `<div class="fb">${on.map(([k, v]) => `<button type="button" class="gl b fx1" data-f="${k}" data-v="All" aria-label="Remove ${esc(v)}">${esc(v)} ×</button>`).join('')}<button type="button" class="gl b" data-fo aria-expanded="${fo}">${IC.filter}Filter${on.length ? ` (${on.length})` : ''}</button></div>${fo ? `<div class="gl dk fp">${pills('Type', T, v => count(v, now.Role))}${pills('Role', R, v => count(now.Type, v))}<button type="button" class="b k" data-fo>Show ${n} ${n === 1 ? 'project' : 'projects'}</button></div>` : ''}`; };
  // rows always fill the width, whatever the filter leaves (pages.mjs builds the same rows)
  const lay = anim => { const a = cards.filter(c => hit(c, now.Type, now.Role)), box = document.createElement('div'), el = (cls, kids) => { const e = document.createElement('div'); e.className = cls; e.append(...kids); return e; }; box.className = 'mz';
    for (const r of mosaic(a.map(c => +c.dataset.a))) { const k = r.at.map(i => a[i]); if (!r.col) { box.append(el('rw'+(k.length === 1 ? ' solo' : ''), k)); continue; } const col = el('sk', k.filter((_, i) => i !== r.big)); col.style.width = r.col; box.append(el('rw bg', r.right ? [col, k[r.big]] : [k[r.big], col])); }
    grid.replaceChildren(box); if (anim) a.forEach((e, i) => { e.classList.remove('rv'); void e.offsetWidth; e.classList.add('rv'); e.style.animationDelay = i*35+'ms'; }); };
  flt.addEventListener('click', e => { const o = e.target.closest('[data-fo]'), b = e.target.closest('[data-f]');
    if (o) { fo = !fo; draw(); flt.querySelector('.fb [data-fo]').focus({ preventScroll: true }); }
    else if (b) { const k = b.dataset.f, v = b.dataset.v; now[k] = v; draw(); lay(true); const s = new URLSearchParams(); if (now.Type !== 'All') s.set('type', now.Type); if (now.Role !== 'All') s.set('role', now.Role); history.replaceState(null, '', location.pathname+(s.size ? '?'+s : '')); ([...flt.querySelectorAll('.fp [data-f]')].find(x => x.dataset.f === k && x.dataset.v === v) || flt.querySelector('.fb [data-fo]')).focus({ preventScroll: true }); } });
  draw(); if (now.Type !== 'All' || now.Role !== 'All') lay();
}

// menu, players, and the picture that grows into the project page
const nv = app.querySelector('nav'), menu = o => { nv.classList.toggle('open', o); nv.querySelector('.mb').setAttribute('aria-expanded', o); };
document.addEventListener('click', e => {
  const q = s => e.target.closest(s); let t;
  if (q('[data-menu]')) menu(!nv.classList.contains('open')); else if (nv.classList.contains('open')) menu(false);
  document.querySelectorAll('.igm[open]').forEach(d => { if (!d.querySelector('summary').contains(e.target)) d.open = false; });
  if (t = q('a[href^="mailto:"],a[href^="tel:"],a[href*="wa.me/"],a[href*="instagram.com/"],a[href*="tiktok.com/"]')) { const h = t.href; count(/^mailto|^tel|wa\.me/.test(h) ? 'Contact pressed' : 'Social opened', { where: /^mailto/.test(h) ? 'Email' : /^tel/.test(h) ? 'Phone' : /wa\.me/.test(h) ? 'WhatsApp' : /tiktok/.test(h) ? 'TikTok' : 'Instagram' }); }
  if (t = q('[data-play],[data-reelp]')) count(/reel$/i.test(t.dataset.name) ? 'Reel played' : 'Video played', { name: t.dataset.name });
  if (t = q('[data-play^="ig:"]')) reelPlayer(t);
  else if (t = q('[data-play]')) player(t.dataset.play, t.dataset.name, t.dataset.poster);
  else if (t = q('[data-reelp]')) reelPlayer(t);
  else if (t = q('[data-view]')) viewer(t);
  else if (t = q('a.th')) { if (!e.metaKey && !e.ctrlKey && !e.shiftKey) t.querySelector('.m').style.viewTransitionName = 'shot'; }
  else if ((t = q('a[href^="/#"]')) && location.pathname === '/') { const el = $(t.hash.slice(1)); if (el) { e.preventDefault(); el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }); } }
});
addEventListener('pageshow', () => app.querySelectorAll('a.th .m').forEach(m => m.style.viewTransitionName = ''));
addEventListener('keydown', e => {
  if (playing()) {
    if (e.key === 'Escape') close(); else if (live && e.key === ' ' && !/BUTTON|A/.test(document.activeElement.tagName)) { e.preventDefault(); live.toggle(); } else if (live && /^Arrow(Left|Right)$/.test(e.key) && document.activeElement.tagName !== 'INPUT') live.skip(e.key === 'ArrowRight' ? 5 : -5);
    else if (e.key === 'Tab') { const f = [...ov.querySelectorAll('button:not([tabindex="-1"]),a[href],input')].filter(x => x.offsetParent), i = f.indexOf(document.activeElement); if (f.length && (i < 0 || i === (e.shiftKey ? 0 : f.length-1))) { e.preventDefault(); f[e.shiftKey ? f.length-1 : 0].focus(); } }
  } else if (e.key === 'Escape') { document.querySelectorAll('.igm[open]').forEach(d => { d.open = false; d.querySelector('summary').focus(); }); if (nv.classList.contains('open')) { menu(false); nv.querySelector('.mb').focus(); } }
});

// forms: sent in the background; without this file they still send the normal way
document.querySelectorAll('[data-form]').forEach(f => {
  const st = f.querySelector('.st'), sum = f.querySelector('.sum'), b = f.querySelector('button.b');
  if (sum) f.addEventListener('change', () => { const a = [...f.querySelectorAll(':checked')].map(x => x.value); sum.textContent = a.length ? 'Your request: '+a.join(', ') : 'Nothing picked yet.'; });
  f.addEventListener('submit', async e => {
    e.preventDefault(); const d = new FormData(), was = b.textContent; for (const k of new Set(new FormData(f).keys())) d.set(k, new FormData(f).getAll(k).join(', '));
    b.disabled = true; b.textContent = 'Sending'; st.textContent = ''; st.classList.remove('bad');
    try { const r = await fetch(f.action, { method: 'POST', body: d, headers: { accept: 'application/json' } }); if (!r.ok) throw 0; count('Message sent'); f.reset(); if (sum) sum.textContent = ''; st.textContent = 'Sent. We’ll get back to you as soon as possible.'; }
    catch { st.classList.add('bad'); st.textContent = 'That didn’t send. Check your connection and try again. What you typed is still here.'; }
    b.disabled = false; b.textContent = was;
  });
});
