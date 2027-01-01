// The dot-grain filter: every thumbnail is redrawn live with a few colours and a fine dot pattern.
// Mark an element with data-v="clip|clip" and/or data-i="still"; add data-tint for dark green only. One WebGL context serves them all.
// Keeps a looping video going: starts it again if the browser paused it, and loads it again if it broke or froze.
window.keepPlaying = v => {
  const now = performance.now(), k = v._k ||= { t: -1, at: now, n: 0 };
  if (v.paused || v.ended) v.play().catch(() => {});
  if (v.currentTime !== k.t) { k.t = v.currentTime; k.at = now; if (!v.error) k.n = 0; return; }
  if (now-k.at > (v.error ? 1500 : 5000)*(1+Math.min(k.n, 6))) { k.n++; k.at = now; v.load(); v.play().catch(() => {}); }
};
window.dither = (() => {
  const g = document.createElement('canvas'), gl = g.getContext('webgl', { premultipliedAlpha: false });
  let P, U = {}, tex;
  if (gl) {
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
    P = gl.createProgram();
    gl.attachShader(P, sh(gl.VERTEX_SHADER, 'attribute vec2 p;varying vec2 u;void main(){u=p*.5+.5;gl_Position=vec4(p,0.,1.);}'));
    gl.attachShader(P, sh(gl.FRAGMENT_SHADER, `precision highp float;varying vec2 u;uniform sampler2D t;uniform vec2 k,f;uniform float tint;
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
void main(){vec2 q=(vec2(u.x,1.-u.y)-f)*k+f;vec3 c=texture2D(t,q).rgb;float n=ign(floor(gl_FragCoord.xy))-.5;
if(tint>.5){float l=pow(dot(c,vec3(.3,.59,.11)),1.25);l=floor(l*3.+.5+n)/3.;c=mix(vec3(.02,.075,.045),vec3(.16,.62,.3),clamp(l,0.,1.));}
else{float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,1.12);c=floor(c*5.+.5+n*1.15)/5.;}
gl_FragColor=vec4(clamp(c,0.,1.),1.);}`));
    gl.linkProgram(P); gl.useProgram(P);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,3,-1,-1,3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(P, 0, 'p'); gl.linkProgram(P); gl.useProgram(P); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    ['k','f','tint'].forEach(n => U[n] = gl.getUniformLocation(P, n));
    tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER, gl.LINEAR],[gl.TEXTURE_MAG_FILTER, gl.LINEAR]].forEach(([a, b]) => gl.texParameteri(gl.TEXTURE_2D, a, b));
  }
  const paint = (it, src, sw, sh) => {
    const d = devicePixelRatio, dot = Math.max(1, Math.round(d*1.5)), w = Math.ceil(it.el.clientWidth*d/dot), h = Math.ceil(it.el.clientHeight*d/dot);
    if (!w || !h || !sw) return;
    if (it.c.width !== w || it.c.height !== h) { it.c.width = w; it.c.height = h; }
    if (g.width < w) g.width = w; if (g.height < h) g.height = h;
    gl.viewport(0, 0, w, h); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src);
    const a = sw/sh, b = w/h; gl.uniform2f(U.k, b > a ? 1 : b/a, b > a ? a/b : 1); gl.uniform2f(U.f, it.fx, it.fy); gl.uniform1f(U.tint, it.tint);
    gl.drawArrays(gl.TRIANGLES, 0, 3); it.x.drawImage(g, 0, g.height-h, w, h, 0, 0, w, h); it.drawn = true;
  };
  return (root, { calm = false, paused = () => false } = {}) => {
    if (!gl) return () => {};
    let run = true, last = 0; const t0 = performance.now();
    const items = [...root.querySelectorAll('.m[data-v],.m[data-i],.ctv[data-v]')].map(el => {
      const c = document.createElement('canvas'), pos = (el.dataset.pos || '50% 50%').split(' ').map(x => parseFloat(x)/100); c.className = 'dz';
      const it = { el, c, x: c.getContext('2d'), vs: [], seen: false, tint: 'tint' in el.dataset ? 1 : 0, fx: pos[0], fy: pos[1] };
      it.img = el.querySelector('img');
      it.list = calm || !el.dataset.v ? [] : el.dataset.v.split('|');
      el.append(c); return it;
    });
    const io = new IntersectionObserver(es => es.forEach(e => {
      const it = items.find(i => i.el === e.target); it.seen = e.isIntersecting;
      if (it.seen && !it.vs.length) it.vs = it.list.map(s => { const v = document.createElement('video'); v.muted = v.loop = v.playsInline = true; v.src = s; v.className = 'dv0'; it.el.insertBefore(v, it.c); return v; });
      if (!it.seen) it.vs.forEach(v => v.pause());
    }), { rootMargin: '80px' });
    items.forEach(i => io.observe(i.el));
    const tick = t => {
      if (!run) return; requestAnimationFrame(tick); if (t-last < 40 || paused()) return; last = t;
      items.forEach(it => {
        if (!it.seen) return;
        const n = it.vs.length, on = n ? Math.floor((t-t0)/2600) % n : -1, v = it.vs[on];
        it.vs.forEach((x, i) => { x.style.opacity = i === on ? 1 : 0; if (i === on || n === 1) window.keepPlaying(x); else if (!x.paused) x.pause(); });
        if (v && v.readyState >= 2) { it.live = true; paint(it, v, v.videoWidth, v.videoHeight); }
        else if (!it.live && it.img && it.img.complete && it.img.naturalWidth) { const key = it.el.clientWidth+'x'+it.el.clientHeight; if (it.key !== key) { it.key = key; paint(it, it.img, it.img.naturalWidth, it.img.naturalHeight); } }
      });
    };
    requestAnimationFrame(tick);
    return () => { run = false; io.disconnect(); items.forEach(i => { i.vs.forEach(v => { v.pause(); v.removeAttribute('src'); v.load(); v.remove(); }); i.c.remove(); }); };
  };
})();
