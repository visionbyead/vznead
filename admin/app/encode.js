// Turns parts of a video into one small silent MP4, here in the browser. Every frame is counted: if one is missed, that part is done again, slower.
window.encodeClip = (() => {
  const u32 = n => [n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255], u16 = n => [n >> 8 & 255, n & 255], str = s => [...s].map(c => c.charCodeAt(0)), flat = a => { const o = []; for (const x of a) typeof x === 'number' ? o.push(x) : x.forEach(y => o.push(y)); return o; };
  const box = (t, ...k) => { const b = flat(k); return [...u32(b.length+8), ...str(t), ...b]; }, full = (t, f, ...k) => box(t, [f >>> 24, f >> 16 & 255, f >> 8 & 255, f & 255], ...k), M = [0x10000,0,0,0,0x10000,0,0,0,0x40000000].flatMap(u32);
  // writes the MP4 file around the compressed frames. Time is counted in 1/90000 of a second
  const mp4 = (fr, w, h, avcC, end) => {
    const S = 90000, ts = fr.map(f => Math.round(f.t*S/1e6)), dur = fr.map((_, i) => Math.max(1, (i+1 < ts.length ? ts[i+1] : Math.round(end*S/1e6))-ts[i])), total = dur.reduce((a, b) => a+b, 0), runs = []; dur.forEach(d => { const l = runs[runs.length-1]; l && l[1] === d ? l[0]++ : runs.push([1, d]); });
    const keys = fr.map((f, i) => f.key ? i+1 : 0).filter(Boolean), ftyp = box('ftyp', str('isom'), u32(512), str('isomiso2avc1mp41'));
    const avc1 = box('avc1', [0,0,0,0,0,0], u16(1), new Array(16).fill(0), u16(w), u16(h), u32(0x480000), u32(0x480000), u32(0), u16(1), new Array(32).fill(0), u16(24), [255,255], box('avcC', [...avcC]), box('colr', str('nclx'), u16(1), u16(1), u16(1), [0]));
    const moov = at => box('moov', full('mvhd', 0, u32(0), u32(0), u32(S), u32(total), u32(0x10000), u16(0x100), new Array(10).fill(0), M, new Array(24).fill(0), u32(2)),
      box('trak', full('tkhd', 3, u32(0), u32(0), u32(1), u32(0), u32(total), new Array(8).fill(0), u16(0), u16(0), u16(0), u16(0), M, u32(w*65536), u32(h*65536)),
        box('mdia', full('mdhd', 0, u32(0), u32(0), u32(S), u32(total), u16(0x55c4), u16(0)), full('hdlr', 0, u32(0), str('vide'), new Array(12).fill(0), str('Video'), [0]),
          box('minf', full('vmhd', 1, new Array(8).fill(0)), box('dinf', full('dref', 0, u32(1), full('url ', 1))),
            box('stbl', full('stsd', 0, u32(1), avc1), full('stts', 0, u32(runs.length), ...runs.map(r => [...u32(r[0]), ...u32(r[1])])), full('stss', 0, u32(keys.length), ...keys.map(u32)), full('stsc', 0, u32(1), u32(1), u32(fr.length), u32(1)), full('stsz', 0, u32(0), u32(fr.length), ...fr.map(f => u32(f.d.length))), full('stco', 0, u32(1), u32(at)))))));
    const at = ftyp.length+moov(0).length+8, size = fr.reduce((a, f) => a+f.d.length, 0);
    return new Blob([new Uint8Array(ftyp), new Uint8Array(moov(at)), new Uint8Array([...u32(size+8), ...str('mdat')]), ...fr.map(f => f.d)], { type: 'video/mp4' });
  };
  const wait = (x, e, ms = 15000) => new Promise((ok, no) => { const k = setTimeout(() => no(Error('This video is too slow to read. Export it as an H.264 MP4 and try again.')), ms); x.addEventListener(e, () => { clearTimeout(k); ok(); }, { once: true }); x.addEventListener('error', () => { clearTimeout(k); no(Error('This video could not be read.')); }, { once: true }); });
  const seek = async (x, t) => { const p = wait(x, 'seeked'); x.currentTime = t; await p; };
  const supported = () => 'VideoEncoder' in window && 'requestVideoFrameCallback' in HTMLVideoElement.prototype;

  const encode = async (url, parts, { wide = 1280, mbps = 2.5, tick = () => {}, stopped = () => false } = {}) => {
    if (!supported()) throw Error('This browser cannot make clips. Open the admin in Chrome.');
    const x = document.createElement('video'); x.muted = true; x.playsInline = true; x.preload = 'auto'; x.src = url; await wait(x, 'loadeddata');
    const sw = x.videoWidth, sh = x.videoHeight, z = Math.min(1, wide/Math.max(sw, sh)), w = Math.max(2, Math.round(sw*z/2)*2), h = Math.max(2, Math.round(sh*z/2)*2);
    const base = { width: w, height: h, bitrate: mbps*1e6, framerate: 30, avc: { format: 'avc' }, latencyMode: 'quality' }; let cfg = null;
    for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.42e028']) { const c = { ...base, codec }; if ((await VideoEncoder.isConfigSupported(c).catch(() => ({}))).supported) { cfg = c; break; } }
    if (!cfg) throw Error('This browser cannot make MP4 clips. Open the admin in Chrome.');
    const cv = document.createElement('canvas'), g = cv.getContext('2d', { alpha: false, colorSpace: 'srgb' }); cv.width = w; cv.height = h; g.imageSmoothingQuality = 'high';
    let out = [], avcC = null, bad = null; const en = new VideoEncoder({ output: (c, m) => { const d = new Uint8Array(c.byteLength); c.copyTo(d); out.push({ d, t: c.timestamp, key: c.type === 'key' }); if (m && m.decoderConfig && m.decoderConfig.description) avcC ||= new Uint8Array(m.decoderConfig.description.slice ? m.decoderConfig.description.slice(0) : m.decoderConfig.description); }, error: e => bad = e }); en.configure(cfg);
    const total = parts.reduce((a, p) => a+p.b-p.a, 0); let past = 0;
    try {
      for (const p of parts) {
        const keep = out.length; let clean = false;
        for (const rate of [1, .5, .25]) {
          // start each part on a full frame, so parts can be joined or redone without touching the others
          out.length = keep; x.playbackRate = rate; await seek(x, p.a); let last = -1, gap = 0, prev = -1, n = 0;
          const put = t => { if (t <= last) return; g.drawImage(x, 0, 0, w, h); const f = new VideoFrame(cv, { timestamp: Math.round((past+t)*1e6) }); en.encode(f, { keyFrame: n%60 === 0 }); f.close(); last = t; n++; tick((past+t)/total); };
          put(0); let seenAt = performance.now();
          await new Promise((ok, no) => {
            const end = f => { clearInterval(k); x.pause(); x.onended = null; f(); };
            const k = setInterval(() => { if (bad) end(() => no(bad)); else if (stopped()) end(() => no(Error('stop'))); else if (performance.now()-seenAt > 8000) end(() => no(Error('The cutting stopped. Keep this tab open in front while it works.'))); }, 200);
            const on = (_, m) => { if (bad || stopped()) return; seenAt = performance.now(); const t = m.mediaTime-p.a; if (prev >= 0) gap = Math.max(gap, m.presentedFrames-prev); prev = m.presentedFrames;
              // films above 30 frames a second keep every second one
              if (t > 0 && t < p.b-p.a-.012 && t-last > (n === 1 ? .012 : .0295)) put(t); if (t >= p.b-p.a-.002) end(ok); else x.requestVideoFrameCallback(on); };
            x.requestVideoFrameCallback(on); x.onended = () => end(ok); x.play().catch(e => end(() => no(e)));
          });
          await en.flush(); if (bad) throw bad; clean = gap <= 1; if (clean) break;
        }
        past += p.b-p.a;
      }
    } finally { x.pause(); x.removeAttribute('src'); x.load(); if (en.state !== 'closed') en.close(); }
    if (!out.length || !avcC) throw Error('That clip could not be made. Try again.');
    return { blob: mp4(out, w, h, avcC, past*1e6), w, h };
  };
  encode.supported = supported; return encode;
})();

// pictures: smaller WebP copies
window.picture = async (src, max, { q = .84, type = 'image/webp', crop } = {}) => {
  const im = src instanceof Blob ? await createImageBitmap(src) : src, iw = im.width, ih = im.height, c = document.createElement('canvas'), g = c.getContext('2d');
  if (crop) { [c.width, c.height] = crop; const z = Math.max(crop[0]/iw, crop[1]/ih); g.imageSmoothingQuality = 'high'; g.drawImage(im, (crop[0]-iw*z)/2, (crop[1]-ih*z)/2, iw*z, ih*z); }
  else { const z = Math.min(1, max/Math.max(iw, ih)); c.width = Math.max(1, Math.round(iw*z)); c.height = Math.max(1, Math.round(ih*z)); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height); }
  const blob = await new Promise(r => c.toBlob(r, type, q)); if (!blob || blob.type !== type) throw Error('This browser cannot save WebP pictures. Open the admin in Chrome.');
  return { blob, w: c.width, h: c.height };
};
