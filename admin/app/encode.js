// Turns parts of a video into one small silent MP4, here in the browser. Every frame is counted: if one is missed, that part is done again, slower.
window.encodeClip = (() => {
  const u32 = n => [n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255], u16 = n => [n >> 8 & 255, n & 255], str = s => [...s].map(c => c.charCodeAt(0)), flat = a => { const o = []; for (const x of a) typeof x === 'number' ? o.push(x) : x.forEach(y => o.push(y)); return o; };
  const box = (t, ...k) => { const b = flat(k); return [...u32(b.length+8), ...str(t), ...b]; }, full = (t, f, ...k) => box(t, [f >>> 24, f >> 16 & 255, f >> 8 & 255, f & 255], ...k), M = [0x10000,0,0,0,0x10000,0,0,0,0x40000000].flatMap(u32);
  // writes the MP4 file around the compressed frames, and the sound if there is any. Time is counted in 1/90000 of a second.
  // Picture and sound are laid down in turns, one second of each, so a film starts playing before all of it has arrived
  const mp4 = (fr, w, h, avcC, end, au) => {
    const S = 90000, ts = fr.map(f => Math.round(f.t*S/1e6)), dur = fr.map((_, i) => Math.max(1, (i+1 < ts.length ? ts[i+1] : Math.round(end*S/1e6))-ts[i])), total = dur.reduce((a, b) => a+b, 0), runs = []; dur.forEach(d => { const l = runs[runs.length-1]; l && l[1] === d ? l[0]++ : runs.push([1, d]); });
    const keys = fr.map((f, i) => f.key ? i+1 : 0).filter(Boolean), ftyp = box('ftyp', str('isom'), u32(512), str('isomiso2avc1mp41'));
    const split = (l, at) => { const o = []; l.forEach((x, i) => { const k = Math.floor(at(x, i)/1e6); (o[k] ||= []).push(x.d || x); }); return o; }, V = split(fr, f => f.t), A = au ? split(au.packets, (_, i) => i*1024/48000*1e6) : [], order = []; for (let k = 0; k < Math.max(V.length, A.length); k++) { if (V[k]) order.push(['v', V[k]]); if (A[k]) order.push(['a', A[k]]); }
    let pos = 0; const places = { v: [], a: [] }; for (const [k, l] of order) { places[k].push([pos, l.length]); pos += l.reduce((a, d) => a+d.length, 0); }
    const chunks = (l, at) => { const r = []; l.forEach(([, n], i) => { if (!r.length || r[r.length-1][1] !== n) r.push([i+1, n]); }); return [full('stsc', 0, u32(r.length), ...r.map(([c, n]) => [...u32(c), ...u32(n), ...u32(1)])), full('stco', 0, u32(l.length), ...l.map(([p]) => u32(at+p)))]; };
    const avc1 = box('avc1', [0,0,0,0,0,0], u16(1), new Array(16).fill(0), u16(w), u16(h), u32(0x480000), u32(0x480000), u32(0), u16(1), new Array(32).fill(0), u16(24), [255,255], box('avcC', [...avcC]), box('colr', str('nclx'), u16(1), u16(1), u16(1), [0]));
    const trak = (id, loud, tw, th, scale, len, type, name, head, entry, table, more, edit) => box('trak', full('tkhd', 3, u32(0), u32(0), u32(id), u32(0), u32(total), new Array(8).fill(0), u16(0), u16(0), u16(loud), u16(0), M, u32(tw*65536), u32(th*65536)), ...(edit ? [box('edts', full('elst', 0, u32(1), u32(total), u32(edit), u32(0x10000)))] : []),
        box('mdia', full('mdhd', 0, u32(0), u32(0), u32(scale), u32(len), u16(0x55c4), u16(0)), full('hdlr', 0, u32(0), str(type), new Array(12).fill(0), str(name), [0]),
          box('minf', head, box('dinf', full('dref', 0, u32(1), full('url ', 1))), box('stbl', full('stsd', 0, u32(1), entry), ...table, ...more))));
    const sizes = l => full('stsz', 0, u32(0), u32(l.length), ...l.map(x => u32((x.d || x).length)));
    // the sound's description: AAC, two channels, 48 kHz
    const tag = (t, ...k) => { const b = flat(k); return [t, 0x80, 0x80, 0x80, b.length, ...b]; }, mp4a = () => box('mp4a', [0,0,0,0,0,0], u16(1), new Array(8).fill(0), u16(2), u16(16), u32(0), u32(48000*65536), full('esds', 0, tag(3, u16(2), [0], tag(4, [0x40, 0x15, 0, 0, 0], u32(128000), u32(128000), tag(5, [...au.asc])), tag(6, [2]))));
    const moov = at => box('moov', full('mvhd', 0, u32(0), u32(0), u32(S), u32(total), u32(0x10000), u16(0x100), new Array(10).fill(0), M, new Array(24).fill(0), u32(au ? 3 : 2)),
      trak(1, 0, w, h, S, total, 'vide', 'Video', full('vmhd', 1, new Array(8).fill(0)), avc1, [full('stts', 0, u32(runs.length), ...runs.map(r => [...u32(r[0]), ...u32(r[1])])), full('stss', 0, u32(keys.length), ...keys.map(u32))], [sizes(fr), ...chunks(places.v, at)]),
      ...(au ? [trak(2, 0x100, 0, 0, 48000, au.packets.length*1024, 'soun', 'Sound', full('smhd', 0, u32(0)), mp4a(), [full('stts', 0, u32(1), u32(au.packets.length), u32(1024))], [sizes(au.packets), ...chunks(places.a, at)], au.lead)] : []));
    const at = ftyp.length+moov(0).length+8;
    return new Blob([new Uint8Array(ftyp), new Uint8Array(moov(at)), new Uint8Array([...u32(pos+8), ...str('mdat')]), ...order.flatMap(x => x[1])], { type: 'video/mp4' });
  };
  const wait = (x, e, ms = 15000) => new Promise((ok, no) => { const k = setTimeout(() => no(Error('This video is too slow to read. Export it as an H.264 MP4 and try again.')), ms); x.addEventListener(e, () => { clearTimeout(k); ok(); }, { once: true }); x.addEventListener('error', () => { clearTimeout(k); no(Error('This video could not be read.')); }, { once: true }); });
  const seek = async (x, t) => { const p = wait(x, 'seeked'); x.currentTime = t; await p; };
  // browsers stop drawing a tab you cannot see, so the work waits until you are back
  const seen = async stopped => { while (document.hidden) { if (stopped()) throw Error('stop'); await new Promise(ok => setTimeout(ok, 300)); } };
  const supported = () => 'VideoEncoder' in window && 'requestVideoFrameCallback' in HTMLVideoElement.prototype;

  // draws pictures onto a canvas of the right size and compresses them
  const pen = async (sw, sh, wide, mbps) => {
    const z = Math.min(1, wide/Math.max(sw, sh)), w = Math.max(2, Math.round(sw*z/2)*2), h = Math.max(2, Math.round(sh*z/2)*2);
    const base = { width: w, height: h, bitrate: mbps*1e6, framerate: 30, avc: { format: 'avc' }, latencyMode: 'quality' }; let cfg = null;
    for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.42e028']) { const c = { ...base, codec }; if ((await VideoEncoder.isConfigSupported(c).catch(() => ({}))).supported) { cfg = c; break; } }
    if (!cfg) throw Error('This browser cannot make MP4 clips. Open the admin in Chrome.');
    const cv = document.createElement('canvas'), g = cv.getContext('2d', { alpha: false, colorSpace: 'srgb' }); cv.width = w; cv.height = h; g.imageSmoothingQuality = 'high';
    const p = { w, h, out: [], avcC: null, bad: null }, en = p.en = new VideoEncoder({ output: (c, m) => { const d = new Uint8Array(c.byteLength); c.copyTo(d); p.out.push({ d, t: c.timestamp, key: c.type === 'key' }); if (m && m.decoderConfig && m.decoderConfig.description) p.avcC ||= new Uint8Array(m.decoderConfig.description.slice ? m.decoderConfig.description.slice(0) : m.decoderConfig.description); }, error: e => p.bad = e }); en.configure(cfg);
    p.put = (img, t, key) => { g.drawImage(img, 0, 0, w, h); const f = new VideoFrame(cv, { timestamp: Math.round(t*1e6) }); en.encode(f, { keyFrame: key }); f.close(); };
    p.end = (secs, sound) => { if (!p.out.length || !p.avcC) throw Error('That clip could not be made. Try again.'); return { blob: mp4(p.out, w, h, p.avcC, secs*1e6, sound), w, h }; };
    return p;
  };

  const encode = async (url, parts, { wide = 1280, mbps = 2.5, tick = () => {}, stopped = () => false, fast = false, sound = null, file = null } = {}) => {
    if (!supported()) throw Error('This browser cannot make clips. Open the admin in Chrome.');
    const x = document.createElement('video'); x.muted = true; x.playsInline = true; x.preload = 'auto'; x.src = url; await wait(x, 'loadeddata');
    const map = file && await inside(file).catch(() => null); if (map) try { const r = await direct(file, map, parts, { w: x.videoWidth, h: x.videoHeight, wide, mbps, tick, stopped, sound }); x.removeAttribute('src'); x.load(); return { ...r, exact: true }; } catch (e) { if (e.message === 'stop') throw e; }
    const P = await pen(x.videoWidth, x.videoHeight, wide, mbps), { out } = P;
    const total = parts.reduce((a, p) => a+p.b-p.a, 0); let past = 0, speeds = fast ? [2, 1, .5, .25] : [1, .5, .25];
    try {
      for (const p of parts) {
        const keep = out.length; let clean = false;
        for (let r = 0; r < speeds.length; r++) {
          const rate = speeds[r]; await seen(stopped); let hid = false;
          // start each part on a full frame, so parts can be joined or redone without touching the others
          out.length = keep; x.playbackRate = rate; await seek(x, p.a); let last = -1, gap = 0, prev = -1, n = 0;
          const put = t => { if (t <= last) return; P.put(x, past+t, n%60 === 0); last = t; n++; tick((past+t)/total); };
          put(0); let seenAt = performance.now();
          await new Promise((ok, no) => {
            const end = f => { clearInterval(k); x.pause(); x.onended = null; f(); };
            const k = setInterval(() => { if (P.bad) end(() => no(P.bad)); else if (document.hidden) { hid = true; end(ok); } else if (stopped()) end(() => no(Error('stop'))); else if (performance.now()-seenAt > 8000) end(() => no(Error('The cutting stopped. Keep this tab open in front while it works.'))); }, 200);
            const on = (_, m) => { if (P.bad || stopped()) return; seenAt = performance.now(); const t = m.mediaTime-p.a; if (prev >= 0) gap = Math.max(gap, m.presentedFrames-prev); prev = m.presentedFrames;
              // films above 30 frames a second keep every second one
              if (t > 0 && t < p.b-p.a-.012 && t-last > (n === 1 ? .012 : .0295)) put(t); if (t >= p.b-p.a-.002) end(ok); else x.requestVideoFrameCallback(on); };
            x.requestVideoFrameCallback(on); x.onended = () => end(ok); x.play().catch(e => end(() => no(e)));
          });
          await P.en.flush(); if (P.bad) throw P.bad; if (hid) { r--; continue; } clean = gap <= 1; if (clean) break;
          // a long film that is too much at double speed goes on at normal speed
          if (rate === 2) { speeds = speeds.slice(1); r--; }
        }
        if (fast && !clean) throw Error('Some pictures were missed in this video. Export it as an H.264 MP4 and try again.');
        past += p.b-p.a;
      }
    } finally { x.pause(); x.removeAttribute('src'); x.load(); if (P.en.state !== 'closed') P.en.close(); }
    return P.end(past, sound);
  };

  // the sound of a film as AAC, or null if it is silent
  const has = async (file, words) => { const n = 4e6, b = new Uint8Array(await new Blob([file.slice(0, n), file.slice(Math.max(n, file.size-n))]).arrayBuffer()), t = new TextDecoder('latin1').decode(b); return words.some(w => t.includes(w)); };
  const soundOf = async (file, dur) => {
    let a; try { a = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(await file.arrayBuffer()); } catch { if (await has(file, ['soun', 'A_AAC', 'A_OPUS', 'A_VORBIS', 'mp4a'])) throw Error('The sound in this video could not be read. Export it as an H.264 MP4 and try again.'); return null; }
    const cfg = { codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 128000 }; if (!window.AudioEncoder || !(await AudioEncoder.isConfigSupported(cfg).catch(() => ({}))).supported) throw Error('This browser cannot save sound. Open the admin in Chrome on a Mac or Windows computer.');
    const packets = []; let asc = null, bad = null; const en = new AudioEncoder({ output: (c, m) => { const d = new Uint8Array(c.byteLength); c.copyTo(d); packets.push(d); if (m && m.decoderConfig && m.decoderConfig.description) { const x = m.decoderConfig.description; asc ||= new Uint8Array(x.buffer ? x.buffer.slice(x.byteOffset, x.byteOffset+x.byteLength) : x.slice(0)); } }, error: e => bad = e }); en.configure(cfg);
    const L = a.getChannelData(0), R = a.numberOfChannels > 1 ? a.getChannelData(1) : L, all = Math.min(a.length, Math.ceil(dur*48000)), N = 4800;
    for (let i = 0; i < all+4800; i += N) { const d = new Float32Array(N*2); if (i < all) { d.set(L.subarray(i, Math.min(all, i+N)), 0); d.set(R.subarray(i, Math.min(all, i+N)), N); } const f = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: N, numberOfChannels: 2, timestamp: Math.round(i/48000*1e6), data: d }); en.encode(f); f.close(); if (en.encodeQueueSize > 60) await new Promise(ok => setTimeout(ok)); if (bad) throw bad; }
    await en.flush(); en.close(); if (bad) throw bad; if (!packets.length || !asc) throw Error('The sound could not be saved. Try again.'); return { packets, asc, lead: LEAD };
  };
  // AAC starts with a little silence of its own. The file tells players to skip it, so sound and picture stay together
  const LEAD = 2112;

  // reads an MP4 or MOV from the inside: where every picture is, and when it shows. Gives null for anything unusual, and then the film is played instead
  const inside = async file => {
    const read = async (a, n) => new DataView(await file.slice(a, a+n).arrayBuffer()), name = (v, o) => String.fromCharCode(v.getUint8(o), v.getUint8(o+1), v.getUint8(o+2), v.getUint8(o+3));
    let moov = null; for (let p = 0, k = 0; p+8 <= file.size && k < 500; k++) { const v = await read(p, 16); let n = v.getUint32(0), t = name(v, 4); if (n === 1) n = Number(v.getBigUint64(8)); if (!n) n = file.size-p; if (n < 8) return null; if (t === 'moof') return null; if (t === 'moov') { if (n > 1e8) return null; moov = await read(p, n); } p += n; }
    if (!moov) return null;
    const kids = (v, a = 8) => { const o = []; for (let p = a; p+8 <= v.byteLength;) { let n = v.getUint32(p), h = 8; if (n === 1) { n = Number(v.getBigUint64(p+8)); h = 16; } if (!n) n = v.byteLength-p; if (n < h || p+n > v.byteLength) break; o.push([name(v, p+4), new DataView(v.buffer, v.byteOffset+p, n)]); p += n; } return o; };
    const get = (v, ...path) => { for (const t of path) { const k = v && kids(v).find(x => x[0] === t); if (!k) return null; v = k[1]; } return v; };
    if (get(moov, 'mvex')) return null; const tr = kids(moov).filter(k => k[0] === 'trak').map(k => k[1]).find(t => { const h = get(t, 'mdia', 'hdlr'); return h && name(h, 16) === 'vide'; }); if (!tr) return null;
    const tk = get(tr, 'tkhd'), m = tk.getUint8(8) ? 60 : 48; if (tk.getInt32(m) !== 65536 || tk.getInt32(m+4) || tk.getInt32(m+12) || tk.getInt32(m+16) !== 65536) return null; // turned on its side
    const mh = get(tr, 'mdia', 'mdhd'), scale = mh.getUint32(mh.getUint8(8) ? 28 : 20), st = get(tr, 'mdia', 'minf', 'stbl'), T = n => get(st, n); let skip = 0;
    const el = get(tr, 'edts', 'elst'); if (el) { if (el.getUint32(12) !== 1) return null; skip = el.getUint8(8) ? Number(el.getBigInt64(24)) : el.getInt32(20); if (skip < 0) return null; }
    const sd = T('stsd'); if (sd.getUint32(12) !== 1) return null; const e = new DataView(sd.buffer, sd.byteOffset+16, sd.byteLength-16), type = name(e, 4), box1 = (t) => (kids(e, 86).find(k => k[0] === t) || [])[1], hex = n => n.toString(16).padStart(2, '0'); let codec, desc;
    if (/^avc[13]$/.test(type) && (desc = box1('avcC'))) codec = 'avc1.'+hex(desc.getUint8(9))+hex(desc.getUint8(10))+hex(desc.getUint8(11));
    else if (/^h(vc|ev)1$/.test(type) && (desc = box1('hvcC'))) { const b = desc.getUint8(9); let c = desc.getUint32(10), x = 0; for (let i = 0; i < 32; i++) { x = (x << 1 | c & 1) >>> 0; c >>>= 1; } const k = []; for (let i = 14; i < 20; i++) k.push(desc.getUint8(i)); while (k.length && !k[k.length-1]) k.pop(); codec = [type, ['', 'A', 'B', 'C'][b >> 6]+(b & 31), x.toString(16), (b & 32 ? 'H' : 'L')+desc.getUint8(20), ...k.map(n => n.toString(16))].join('.'); }
    else return null;
    const config = { codec, codedWidth: e.getUint16(32), codedHeight: e.getUint16(34), description: new Uint8Array(desc.buffer, desc.byteOffset+8, desc.byteLength-8).slice() }; if (!window.VideoDecoder || !(await VideoDecoder.isConfigSupported(config).catch(() => ({}))).supported) return null;
    const sz = T('stsz'); if (!sz) return null; const one = sz.getUint32(12), n = sz.getUint32(16), S = Array.from({ length: n }, (_, i) => ({ n: one || sz.getUint32(20+i*4), at: 0, t: 0, key: false }));
    const co = T('stco') || T('co64'), wide = !T('stco'), sc = T('stsc'), runs = Array.from({ length: sc.getUint32(12) }, (_, i) => [sc.getUint32(16+i*12), sc.getUint32(20+i*12)]); let i = 0; for (let c = 1, r = 0; c <= co.getUint32(12) && i < n; c++) { while (runs[r+1] && runs[r+1][0] <= c) r++; let at = wide ? Number(co.getBigUint64(16+(c-1)*8)) : co.getUint32(16+(c-1)*4); for (let k = 0; k < runs[r][1] && i < n; k++) { S[i].at = at; at += S[i++].n; } } if (i !== n || !n) return null;
    const tt = T('stts'); let dts = 0; i = 0; for (let r = 0; r < tt.getUint32(12); r++) for (let k = tt.getUint32(16+r*8); k && i < n; k--) { S[i++].t = dts; dts += tt.getUint32(20+r*8); }
    const ct = T('ctts'); if (ct) { i = 0; for (let r = 0; r < ct.getUint32(12); r++) for (let k = ct.getUint32(16+r*8); k && i < n; k--) S[i++].t += ct.getInt32(20+r*8); }
    const ss = T('stss'); if (ss) for (let r = 0; r < ss.getUint32(12); r++) S[ss.getUint32(16+r*4)-1].key = true; else S.forEach(x => x.key = true); S.forEach(x => x.t = (x.t-skip)/scale); return S[0].key ? { config, samples: S } : null;
  };
  // every picture is taken straight from the file, so none is missed, and it goes on in a tab you cannot see
  const direct = async (file, map, parts, { w, h, wide, mbps, tick, stopped, sound }) => {
    const P = await pen(w, h, wide, mbps), S = map.samples, us = t => Math.round(t*1e6), total = parts.reduce((a, p) => a+p.b-p.a, 0); let bad = null, past = 0, all = 0, got, last, n, now;
    const de = new VideoDecoder({ error: e => bad = e, output: f => { try { const t = f.timestamp; if (!bad && t >= now.from && t < now.to) { got++; const at = last < 0 ? 0 : t/1e6-now.a; if (last < 0 || at-last > .0295) { P.put(f, past+at, n%60 === 0); last = at; n++; all++; tick(Math.min(1, (past+at)/total)); } } } catch (e) { bad = e; } finally { f.close(); } } }); de.configure({ ...map.config, hardwareAcceleration: 'no-preference' });
    const next = x => new Promise(ok => { const k = setTimeout(ok, 2000); x.addEventListener('dequeue', () => { clearTimeout(k); ok(); }, { once: true }); });
    try {
      for (const p of parts) {
        // begin with the picture on screen at the start of the part, and read from the full picture before it
        let from = -Infinity, low = Infinity, k = 0, end = 0, want = 0; for (const x of S) { const t = us(x.t); low = Math.min(low, t); if (t <= us(p.a)+500) from = Math.max(from, t); } if (from === -Infinity) from = low; const to = us(p.b)-500;
        S.forEach((x, i) => { const t = us(x.t); if (x.key && t <= from) k = i; if (t >= from && t < to) { end = i+1; want++; } }); now = { from, to, a: p.a }; got = 0; last = -1; n = 0;
        for (let i = k; i < end;) {
          // read about 8 MB at a time
          let j = i, lo = S[i].at, hi = lo+S[i].n; while (j+1 < end) { const x = S[j+1], a = Math.min(lo, x.at), b = Math.max(hi, x.at+x.n); if (b-a > 8e6) break; lo = a; hi = b; j++; }
          const b = new Uint8Array(await file.slice(lo, hi).arrayBuffer());
          for (; i <= j; i++) { const x = S[i]; if (bad || P.bad) throw bad || P.bad; if (stopped()) throw Error('stop'); de.decode(new EncodedVideoChunk({ type: x.key ? 'key' : 'delta', timestamp: us(x.t), data: b.subarray(x.at-lo, x.at-lo+x.n) })); while (de.decodeQueueSize > 12 && !bad) await next(de); while (P.en.encodeQueueSize > 12 && !P.bad) await next(P.en); }
        }
        await de.flush(); if (bad || P.bad) throw bad || P.bad; if (!want || got !== want) throw Error('missed'); past += p.b-p.a;
      }
      await P.en.flush(); if (P.bad) throw P.bad; if (P.out.length !== all) throw Error('missed'); return P.end(total, sound);
    } finally { if (de.state !== 'closed') de.close(); if (P.en.state !== 'closed') P.en.close(); }
  };

  // a whole film, smaller, with its sound. Up to 10 minutes: 1080p. Longer: 720p. A film that is small already is kept as it is
  const TOP = 3e8, film = async (file, { tick = () => {}, stopped = () => false } = {}) => {
    if (file.size > 19e8) throw Error('This file is over 1.9 GB. Export a smaller H.264 MP4 and try again.');
    const url = URL.createObjectURL(file), x = document.createElement('video'); x.muted = true; x.preload = 'auto'; x.playsInline = true; x.src = url;
    try {
      await wait(x, 'loadeddata').catch(() => { throw Error('This video could not be opened here. Export it as an H.264 MP4 and try again.'); }); const dur = x.duration, w = x.videoWidth, h = x.videoHeight, long = dur > 600, wide = long ? 1280 : 1920, mbps = long ? 1.5 : 3.5;
      if (!w || !isFinite(dur)) throw Error('This video could not be read. Export it as an H.264 MP4 and try again.');
      // the picture shown before it plays: bright enough and full of detail
      let best = null; for (let i = 0; i < 7; i++) { await seek(x, dur*(i+.5)/7); const c = document.createElement('canvas'); c.width = 96; c.height = Math.max(2, Math.round(96*h/w)); const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(x, 0, 0, c.width, c.height); const p = g.getImageData(0, 0, c.width, c.height).data; let m = 0, e = 0; for (let k = 4; k < p.length; k += 4) { m += p[k+1]; if (k/4%c.width) e += Math.abs(p[k+1]-p[k-3]); } m /= p.length/4; const s = e*(m < 30 || m > 225 ? .2 : 1); if (!best || s > best.s) best = { s, t: x.currentTime }; }
      await seek(x, best.t); const c = document.createElement('canvas'), z = Math.min(1, 1920/Math.max(w, h)); c.width = Math.round(w*z); c.height = Math.round(h*z); c.getContext('2d').drawImage(x, 0, 0, c.width, c.height); const poster = await new Promise(ok => c.toBlob(ok, 'image/webp', .92)); x.removeAttribute('src'); x.load();
      const plain = /\.(mp4|m4v)$/i.test(file.name) && file.size*8/dur < (mbps+.9)*1e6 && Math.max(w, h) <= wide && file.size <= TOP && await has(file, ['avcC']) && !await has(file, ['hvcC', 'av1C', 'vpcC', 'ac-3', 'ec-3']);
      if (plain) return { blob: new Blob([file], { type: 'video/mp4' }), w, h, dur, poster, kept: true };
      if (dur*(mbps+.128)*1e6/8 > TOP) throw Error(`This video is ${Math.round(dur/60)} minutes long, too long for the storage. Put it on YouTube and paste the link.`);
      const sound = await soundOf(file, dur); if (stopped()) throw Error('stop');
      const parts = []; for (let a = 0; a < dur-.02; a += 10) parts.push({ a, b: dur-a < 12 ? dur : a+10 }); const l = parts.findIndex(p => p.b === dur); parts.length = l+1;
      const r = await encode(url, parts, { wide, mbps, tick, stopped, fast: true, sound, file }); if (r.blob.size > TOP) throw Error('This video is still over 300 MB. Put it on YouTube and paste the link.'); return { ...r, dur, poster };
    } finally { x.removeAttribute('src'); x.load(); URL.revokeObjectURL(url); }
  };
  encode.supported = supported; encode.film = film; return encode;
})();

// pictures: smaller WebP copies
window.picture = async (src, max, { q = .84, type = 'image/webp', crop } = {}) => {
  const im = src instanceof Blob ? await createImageBitmap(src) : src, iw = im.width, ih = im.height, c = document.createElement('canvas'), g = c.getContext('2d');
  if (crop) { [c.width, c.height] = crop; const z = Math.max(crop[0]/iw, crop[1]/ih); g.imageSmoothingQuality = 'high'; g.drawImage(im, (crop[0]-iw*z)/2, (crop[1]-ih*z)/2, iw*z, ih*z); }
  else { const z = Math.min(1, max/Math.max(iw, ih)); c.width = Math.max(1, Math.round(iw*z)); c.height = Math.max(1, Math.round(ih*z)); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height); }
  const blob = await new Promise(r => c.toBlob(r, type, q)); if (!blob || blob.type !== type) throw Error('This browser cannot save WebP pictures. Open the admin in Chrome.');
  return { blob, w: c.width, h: c.height };
};
