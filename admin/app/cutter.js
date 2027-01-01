// The timeline: choose up to 3 clips, 3 images and a thumbnail made of up to 6 short cuts from one big video, then cut and compress them here, in the browser.
// The big file is only read from disk. It is never copied or sent anywhere.
window.cutter = (root, s, { icons: IC, calm, done, leave, say, keep }) => {
  const MAX = 3, TOP = 10, LEN = 5, MBPS = 2.5, q = x => root.querySelector(x), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const esc = x => String(x).replace(/[&<>"]/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' }[c]));
  const size = b => b >= 1e9 ? (b/1e9).toFixed(2)+' GB' : b >= 1e6 ? (b/1e6).toFixed(1)+' MB' : Math.round(b/1e3)+' KB';
  const time = (t, f) => { t = Math.max(0, t); const m = Math.floor(t/60), x = t-m*60; return `${m}:${f ? x.toFixed(1).padStart(4, '0') : String(Math.floor(x)).padStart(2, '0')}`; };
  s.clips ||= []; s.imgs ||= []; s.cuts ||= [];
  // c: clips for Selects. t: the cuts that are joined into the moving thumbnail
  const LIST = { c: s.clips, t: s.cuts, i: s.imgs }, LIM = { c: { max: 3, len: 5, min: 1, top: 10, n: 'Clip' }, t: { max: 6, len: 1.2, min: .4, top: 3, n: 'Thumbnail cut' } };
  const D = s.dur; let sel = null, zoom = 1, run = true, busy = false, stop = false;
  root.innerHTML = `<button class="bk" data-c="leave">${IC.back}Back to the project</button><header><div><h1>Choose your moments</h1><p>${esc(s.name)}, ${size(s.size)}, ${time(D)} long. It stays on this computer.</p></div><button class="b q" data-c="auto">Pick for me</button></header>
  <div class="cw"><div><div class="mon ${s.h > s.w ? 'up' : ''}"><video src="${s.url}" muted playsinline preload="auto"></video></div>
  <div class="tp"><button class="b q" data-c="play">Play</button><button class="b q" data-c="prev" aria-label="Back a little">−0.1</button><button class="b q" data-c="next" aria-label="Forward a little">+0.1</button><output>0:00.0</output></div></div>
  <div class="picks"><h2 id="nc"></h2><div class="pk" id="pc"></div><h2 id="ni"></h2><div class="pk" id="pi"></div><div class="tnh"><h2 id="nt"></h2><button class="b q" data-c="tplay">Play thumbnail</button></div><div class="pk six" id="pt"></div></div></div>
  <div class="tb"><button class="b" data-c="clip">Add clip here</button><button class="b" data-c="img">Grab image here</button><button class="b wh" data-c="cut">Add thumbnail cut</button><span class="sp"></span><button class="b q" data-c="out" aria-label="Zoom out">−</button><button class="b q" data-c="in" aria-label="Zoom in">+</button></div>
  <div class="tw" tabindex="-1"><div class="ti"><div class="ru"></div><div class="fl"></div><div class="bl"></div><div class="hd"></div></div></div>
  <p class="sub">Drag a green block to move it. Drag its ends to make it shorter or longer, up to ${TOP} seconds. The white blocks underneath are your thumbnail cuts, and they play in number order. Zoom in for long films.</p>
  <div class="fin"><span id="sum"></span><button class="b" data-c="go">Cut and compress</button></div>`;
  const v = q('.mon video'), tw = q('.tw'), ti = q('.ti'), fl = q('.fl'), hd = q('.hd');

  // one hidden player reads frames, one request at a time
  const sk = document.createElement('video'); sk.muted = true; sk.playsInline = true; sk.preload = 'auto'; sk.src = s.url;
  const seek = (x, t) => new Promise((ok, no) => { const k = setTimeout(() => end(no), 8000), f = () => end(ok), end = r => { clearTimeout(k); x.removeEventListener('seeked', f); r(); }; x.addEventListener('seeked', f); x.currentTime = clamp(t, 0, D-.05); });
  let chain = new Promise((ok, no) => { sk.onloadeddata = ok; sk.onerror = no; });
  const frame = (t, w, want = () => true) => { const r = chain.then(async () => { if (!run || !want()) return null; await seek(sk, t); const c = document.createElement('canvas'); c.width = w; c.height = Math.round(w*s.h/s.w); c.getContext('2d').drawImage(sk, 0, 0, c.width, c.height); return c; }); chain = r.catch(() => {}); return r.catch(() => null); };

  // film strip: only what you can see is read
  const cache = new Map(), SW = 96, SH = 60; let pass = 0;
  const strip = () => {
    const my = ++pass, W = ti.clientWidth, n = Math.ceil(W/SW), a = Math.max(0, Math.floor(tw.scrollLeft/SW)-1), b = Math.min(n, Math.ceil((tw.scrollLeft+tw.clientWidth)/SW)+1); fl.innerHTML = '';
    for (let i = a; i < b; i++) { const t = (i+.5)*SW/W*D; if (t > D) break; const c = document.createElement('canvas'), k = t.toFixed(1); c.width = SW*2; c.height = SH*2; c.style.left = i*SW+'px'; fl.append(c);
      const put = f => { const z = Math.max(c.width/f.width, c.height/f.height); c.getContext('2d').drawImage(f, (c.width-f.width*z)/2, (c.height-f.height*z)/2, f.width*z, f.height*z); };
      if (cache.has(k)) put(cache.get(k)); else frame(t, 200, () => my === pass).then(f => { if (f) { cache.set(k, f); put(f); } }); }
    const step = [.5,1,2,5,10,15,30,60,120,300,600].find(x => x/D*W > 70) || 1200; let h = ''; for (let t = 0; t < D; t += step) h += `<i style="left:${t/D*100}%">${time(t, step < 1)}</i>`; q('.ru').innerHTML = h;
  };
  const setZoom = z => { const at = v.currentTime/D; zoom = clamp(z, 1, Math.max(1, D*60/tw.clientWidth)); ti.style.width = zoom*100+'%'; tw.scrollLeft = at*ti.clientWidth-tw.clientWidth/2; strip(); };
  let sc; tw.addEventListener('scroll', () => { clearTimeout(sc); sc = setTimeout(strip, 120); });
  const ro = new ResizeObserver(() => { clearTimeout(sc); sc = setTimeout(strip, 120); }); ro.observe(tw);

  const blocks = () => { q('.bl').innerHTML = ['c', 't'].flatMap(k => LIST[k].map((c, i) => `<div class="cb ${k === 't' ? 'tc' : ''} ${sel && sel.k === k && sel.i === i ? 'on' : ''}" data-k="${k}" data-b="${i}" tabindex="0" role="group" aria-label="${LIM[k].n} ${i+1}, ${time(c.a, 1)} to ${time(c.b, 1)}. Arrow keys move it, Shift and arrow keys change the end." style="left:${c.a/D*100}%;width:${(c.b-c.a)/D*100}%"><i data-h="a"></i><b>${i+1}</b><i data-h="b"></i></div>`)).join('') + s.imgs.map((t, i) => `<button class="ib ${sel && sel.k === 'i' && sel.i === i ? 'on' : ''}" data-m="${i}" aria-label="Image ${i+1} at ${time(t, 1)}" style="left:${t/D*100}%">${i+1}</button>`).join(''); };
  const sum = () => { keep(); const n = s.clips.length+s.imgs.length+s.cuts.length, e = s.clips.reduce((a, c) => a+(c.b-c.a)*MBPS*1e6/8, 0)+s.cuts.reduce((a, c) => a+(c.b-c.a)*1.5e6/8, 0)+s.imgs.length*25e4; q('#sum').innerHTML = n ? `<b>About ${size(e)} goes to GitHub.</b> The ${size(s.size)} film stays here.` : 'Add a clip or an image to start.'; q('[data-c=go]').disabled = !n || busy; };
  const shot = async (el, t) => { const f = await frame(t, 320); if (f && el.isConnected) { f.className = 'sh'; el.prepend(f); } };
  const cards = () => {
    q('#nc').textContent = `Clips, ${s.clips.length} of ${MAX}`; q('#ni').textContent = `Images, ${s.imgs.length} of ${MAX}`;
    const nm = k => k === 'i' ? 'image' : LIM[k].n.toLowerCase(), one = (k, i, l) => `<div class="pc1"><button class="go1" data-sel="${k}${i}" aria-label="Show ${nm(k)} ${i+1}"></button><span>${l}</span><button data-rm="${k}${i}" aria-label="Remove ${nm(k)} ${i+1}">Remove</button></div>`, empty = (a, n, m = MAX) => Array.from({ length: m-a }, () => `<div class="pc1 no"><div>${n}</div></div>`).join('');
    q('#pc').innerHTML = s.clips.map((c, i) => one('c', i, `${(c.b-c.a).toFixed(1)} s`)).join('')+empty(s.clips.length, 'Optional'); q('#pi').innerHTML = s.imgs.map((t, i) => one('i', i, time(t, 1))).join('')+empty(s.imgs.length, 'Optional');
    q('#nt').textContent = s.cuts.length ? `Thumbnail, ${s.cuts.length} of ${LIM.t.max} cuts, ${s.cuts.reduce((a, c) => a+c.b-c.a, 0).toFixed(1)} s` : 'Thumbnail cuts, optional'; q('[data-c=tplay]').hidden = !s.cuts.length; q('#pt').innerHTML = s.cuts.map((c, i) => one('t', i, `${(c.b-c.a).toFixed(1)} s`)).join('')+empty(s.cuts.length, '', LIM.t.max);
    s.cuts.forEach((c, i) => shot(q(`[data-sel=t${i}]`), c.a));
    s.clips.forEach((c, i) => shot(q(`[data-sel=c${i}]`), c.a)); s.imgs.forEach((t, i) => shot(q(`[data-sel=i${i}]`), t));
  };
  const all = () => { blocks(); cards(); sum(); };
  const pick = (k, i, play) => { sel = { k, i }; v.currentTime = k === 'i' ? s.imgs[i] : LIST[k][i].a; blocks(); k !== 'i' && play ? v.play().catch(() => {}) : v.pause(); };
  const show = () => { const x = v.currentTime/D*ti.clientWidth; if (x < tw.scrollLeft || x > tw.scrollLeft+tw.clientWidth) tw.scrollLeft = x-tw.clientWidth/2; };

  // the clearest moment in each part of the film: bright enough, detailed, and not a lookalike of one already picked
  const auto = async btn => {
    btn.disabled = true; btn.textContent = 'Looking through the film'; const best = [], seen = [];
    for (let p = 0; p < 6 && run; p++) { let top = null; for (let j = 0; j < 6; j++) { const t = D*(p+(j+.5)/6)/6, f = await frame(t, 96); if (!f) continue; const w = f.width, h = f.height, px = f.getContext('2d').getImageData(0, 0, w, h).data, L = i => px[i*4]*.3+px[i*4+1]*.59+px[i*4+2]*.11; const sig = []; let m = 0, g = 0; for (let y = 0; y < h-1; y++) for (let x = 0; x < w-1; x++) { const i = y*w+x; m += L(i); if (!(x%6) && !(y%6)) sig.push(L(i)); g += Math.abs(L(i)-L(i+1))+Math.abs(L(i)-L(i+w)); } m /= w*h; const far = Math.min(40, ...seen.map(o => o.reduce((a, b, i) => a+Math.abs(b-sig[i]), 0)/sig.length)), sc = g/(w*h)*(m < 30 || m > 225 ? .2 : 1)*(far/40)**2; if (!top || sc > top.sc) top = { t, sc, sig }; } if (top) { best.push(top.t); seen.push(top.sig); } }
    if (!run) return; const len = Math.min(LEN, D/6); const span = (t, l) => { const a = clamp(t-l/2, 0, D-l); return { a, b: a+l }; }, set = (l, x) => l.splice(0, l.length, ...x); set(s.clips, best.filter((_, i) => !(i%2)).map(t => span(t, len))); set(s.imgs, best.filter((_, i) => i%2)); set(s.cuts, best.map(t => span(t, Math.min(LIM.t.len, D/6)))); sel = null; all(); btn.disabled = false; btn.textContent = 'Pick for me'; say('Picked clips, images and thumbnail cuts. Change anything you like.');
  };

  const base = s.name.replace(/\.[^.]+$/, '');
  const cutClip = async (parts, name, tick, { wide = 1280, mbps = MBPS, thumb = false } = {}) => { const r = await window.encodeClip(s.url, parts, { file: s.file, wide, mbps, tick, stopped: () => stop || !run }); return { name: `${base} ${name}.mp4`, blob: r.blob, video: true, thumb, w: r.w, h: r.h }; };
  const cutImg = async (t, n) => { const f = await frame(t, Math.min(s.w, 1920)); if (!f) throw Error('That image could not be read.'); const r = await window.picture(f, 1920); return { name: `${base} image ${n}.webp`, blob: r.blob, video: false, w: r.w, h: r.h }; };
  const go = async () => {
    busy = true; stop = false; v.pause(); root.classList.add('busy'); const jobs = s.clips.length+s.imgs.length+(s.cuts.length ? 1 : 0), out = []; let n = 0;
    q('.fin').innerHTML = `<div class="wk"><b id="wt"></b><progress max="1" value="0" aria-label="Progress"></progress></div><button class="b q" data-c="stop">Stop</button>`;
    const tick = p => { const b = q('progress'); if (b) b.value = (n+clamp(p, 0, 1))/jobs; }, label = t => q('#wt').textContent = t;
    try {
      for (const [i, c] of s.clips.entries()) { label(`Cutting clip ${i+1} of ${s.clips.length}`); out.push(await cutClip([c], 'clip '+(i+1), tick)); n++; tick(0); }
      if (s.cuts.length) { label(`Joining ${s.cuts.length} ${s.cuts.length > 1 ? 'cuts' : 'cut'} into your thumbnail`); out.push(await cutClip(s.cuts, 'thumbnail', tick, { wide: 720, mbps: 1.5, thumb: true })); n++; tick(0); }
      for (const [i, t] of s.imgs.entries()) { label(`Saving image ${i+1} of ${s.imgs.length}`); out.push(await cutImg(t, i+1)); n++; tick(0); }
      if (run) done(out.map(f => ({ name: f.name, url: URL.createObjectURL(f.blob), blob: f.blob, video: f.video, thumb: f.thumb, w: f.w, h: f.h, size: f.blob.size })));
    } catch (e) { if (!run) return; busy = false; root.classList.remove('busy'); q('.fin').innerHTML = '<span id="sum"></span><button class="b" data-c="go">Cut and compress</button>'; sum(); say(e.message === 'stop' ? 'Stopped. Your choices are still here.' : e.message || 'That did not work. Try again.'); }
  };

  const put = k => { const L = LIST[k], m = LIM[k]; if (L.length >= m.max) return say(k === 'c' ? 'You have 3 clips. Remove one first.' : 'You have 6 thumbnail cuts. Remove one first.'); const l = Math.min(m.len, D), a = clamp(v.currentTime, 0, D-l); L.push({ a, b: a+l }); sel = { k, i: L.length-1 }; all(); };
  const add = { clip: () => put('c'), cut: () => put('t'), tplay: () => { pick('t', 0, true); sel.seq = true; }, img: () => { if (s.imgs.length >= MAX) return say('You have 3 images. Remove one first.'); s.imgs.push(v.currentTime); sel = { k: 'i', i: s.imgs.length-1 }; all(); } };
  const click = e => {
    const t = e.target.closest('[data-c],[data-sel],[data-rm],[data-m]'); if (!t) return; const c = t.dataset.c;
    if (c === 'stop') stop = true; else if (c === 'leave') leave(); else if (busy) return;
    else if (c === 'play') { if (v.paused) { sel = null; blocks(); v.play().catch(() => {}); } else v.pause(); } else if (c === 'prev' || c === 'next') { v.pause(); v.currentTime = clamp(v.currentTime+(c === 'next' ? .1 : -.1), 0, D); }
    else if (add[c]) add[c](); else if (c === 'auto') auto(t); else if (c === 'in') setZoom(zoom*2); else if (c === 'out') setZoom(zoom/2); else if (c === 'go') go();
    else if (t.dataset.sel) { pick(t.dataset.sel[0], +t.dataset.sel[1], true); show(); } else if (t.dataset.rm) { LIST[t.dataset.rm[0]].splice(+t.dataset.rm[1], 1); sel = null; all(); } else if (t.dataset.m) pick('i', +t.dataset.m);
  };
  // drag: a block, one of its ends, or the empty strip to scrub
  let g = null; const at = e => clamp((e.clientX-ti.getBoundingClientRect().left)/ti.clientWidth*D, 0, D);
  const down = e => { if (busy || e.button || e.target.closest('.ib')) return; const b = e.target.closest('.cb'); v.pause(); ti.setPointerCapture(e.pointerId); g = b ? (({ k, b: i }) => ({ c: LIST[k][i], k, h: e.target.dataset.h, t: at(e), a: LIST[k][i].a, b: LIST[k][i].b }))(b.dataset) : {}; if (b) { sel = { k: b.dataset.k, i: +b.dataset.b }; blocks(); } else { sel = null; blocks(); v.currentTime = at(e); } e.preventDefault(); };
  const fit = (k, c, h, a, b) => { const { top: TOP, min: MIN } = LIM[k]; if (h === 'a') c.a = clamp(a, Math.max(0, c.b-TOP), c.b-MIN); else if (h === 'b') c.b = clamp(b, c.a+MIN, Math.min(D, c.a+TOP)); else { const l = c.b-c.a; c.a = clamp(a, 0, D-l); c.b = c.a+l; } v.currentTime = h === 'b' ? c.b : c.a; blocks(); sum(); };
  const move = e => { if (!g) return; if (!g.c) { v.currentTime = at(e); return; } const k = at(e)-g.t; fit(g.k, g.c, g.h, g.a+k, g.b+k); };
  const upp = () => { if (g && g.c) cards(); g = null; };
  const keys = e => { const b = e.target.closest && e.target.closest('.cb'); if (b && /^Arrow(Left|Right)$/.test(e.key) && !busy) { const i = +b.dataset.b, w = b.dataset.k, c = LIST[w][i], k = e.key === 'ArrowRight' ? .1 : -.1; e.preventDefault(); sel = { k: w, i }; fit(w, c, e.shiftKey ? 'b' : '', c.a+k, c.b+k); cards(); q(`[data-k="${w}"][data-b="${i}"]`).focus(); } };
  root.addEventListener('click', click); ti.addEventListener('pointerdown', down); ti.addEventListener('pointermove', move); ti.addEventListener('pointerup', upp); ti.addEventListener('pointercancel', upp); root.addEventListener('keydown', keys);
  const warn = e => { if (busy) e.preventDefault(); }; addEventListener('beforeunload', warn);
  const loop = () => { if (!run) return; requestAnimationFrame(loop); hd.style.left = v.currentTime/D*100+'%'; const o = q('output'), t = time(v.currentTime, 1), p = q('[data-c=play]'), l = v.paused ? 'Play' : 'Pause'; if (o.textContent !== t) o.textContent = t; if (p.textContent !== l) p.textContent = l;
    if (!v.paused) { const L = sel && sel.k !== 'i' && LIST[sel.k], c = L && L[sel.i]; if (c && v.currentTime >= c.b && !v.seeking) { if (sel.seq) { sel.i = (sel.i+1)%L.length; blocks(); } v.currentTime = L[sel.i].a; } if (!calm) show(); } }; loop();
  strip(); all();
  return () => { run = false; stop = true; ro.disconnect(); root.classList.remove('busy'); root.removeEventListener('click', click); root.removeEventListener('keydown', keys); removeEventListener('beforeunload', warn); [v, sk].forEach(x => { x.pause(); x.removeAttribute('src'); x.load(); }); };
};
