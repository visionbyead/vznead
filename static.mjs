// A small web server for previews on this computer: old addresses, missing pages, video seeking and headers work as they do on Netlify.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.xml': 'application/xml', '.txt': 'text/plain', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
export const serve = (dir, port, { extra = {}, first } = {}) => http.createServer(async (q, r) => {
  if (first && await first(q, r)) return;
  let u; try { u = decodeURIComponent(q.url.split('?')[0]); } catch { r.writeHead(400); return r.end(); }
  let f = path.join(dir, path.normalize(u)), code = 200; if (!f.startsWith(dir)) { r.writeHead(400); return r.end(); }
  const red = fs.existsSync(dir+'/_redirects') && fs.readFileSync(dir+'/_redirects', 'utf8').split('\n').map(l => l.split(' ')).find(l => decodeURIComponent(l[0]) === u); if (red) { r.writeHead(301, { location: red[1] }); return r.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) { if (!u.endsWith('/')) { r.writeHead(301, { location: u+'/' }); return r.end(); } f += 'index.html'; }
  if (!fs.existsSync(f)) { f = dir+'/404.html'; code = 404; if (!fs.existsSync(f)) { r.writeHead(503); return r.end('Building'); } }
  const z = fs.statSync(f).size, h = { 'content-type': T[path.extname(f)] || 'application/octet-stream', 'accept-ranges': 'bytes', 'cache-control': 'no-cache', ...extra }, m = /bytes=(\d*)-(\d*)/.exec(q.headers.range || '');
  if (m) { const a = +m[1] || 0, b = Math.min(m[2] ? +m[2] : z-1, z-1); if (a > b) { r.writeHead(416); return r.end(); } r.writeHead(206, { ...h, 'content-range': `bytes ${a}-${b}/${z}`, 'content-length': b-a+1 }); return fs.createReadStream(f, { start: a, end: b }).pipe(r); }
  if (/\.(html|js|css|svg|xml)$/.test(f) && /gzip/.test(q.headers['accept-encoding'] || '')) { r.writeHead(code, { ...h, 'content-encoding': 'gzip' }); return fs.createReadStream(f).pipe(zlib.createGzip()).pipe(r); }
  r.writeHead(code, { ...h, 'content-length': z }); fs.createReadStream(f).pipe(r);
}).listen(port, '127.0.0.1');
