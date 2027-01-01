// Puts a full film in Cloudflare R2. It always makes a smaller copy first, and it stops at 8 GB, so the free 10 GB never runs out.
//   node cloud/add.mjs "/path/to/film.mov" short-name         make the smaller copy and upload it
//   node cloud/add.mjs "/path/to/film.mov" short-name --try   only make the copy, upload nothing
// Your original file is never changed. films.json keeps the list of what is stored, and how big each film is.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), LIST = path.join(here, 'films.json'), MAX = 8e9, EACH = 300e6, mb = n => (n/1e6).toFixed(1)+' MB', stop = m => { console.error(m); process.exit(1); };
const [src, name] = process.argv.slice(2), dry = process.argv.includes('--try');
if (!src || !fs.existsSync(src)) stop('There is no film at '+src); if (!/^[a-z0-9-]+$/.test(name || '')) stop('The short name may only use small letters, numbers and dashes');
const films = JSON.parse(fs.readFileSync(LIST)), file = name+'.mp4', dir = path.join(os.tmpdir(), 'vznead-films'), out = path.join(dir, file); if (films[file] && !dry) stop(file+' is stored already. Use another name, because browsers keep the old one');
const info = f => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,bit_rate', '-of', 'json', f])).format;
fs.mkdirSync(dir, { recursive: true });
const make = (vf, video) => execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-i', src, '-map', '0:v:0', '-map', '0:a:0?', ...(vf ? ['-vf', vf, '-fpsmax', '30'] : []), ...video, '-map_metadata', '-1', '-movflags', '+faststart', out], { stdio: 'inherit' });
const fit = n => `scale='if(gte(iw,ih),min(${n},iw),-2)':'if(gte(iw,ih),-2,min(${n},ih))':flags=lanczos,format=yuv420p`, x264 = (crf, max) => ['-c:v', 'libx264', '-preset', 'slow', '-crf', crf, '-maxrate', max+'M', '-bufsize', max*2+'M', '-profile:v', 'high', '-g', '60', '-c:a', 'aac', '-b:a', '128k', '-ac', '2'];
// up to 10 minutes: 1080p. Longer: 720p, so one long film cannot fill the space
const long = +info(src).duration > 600; make(fit(long ? 1280 : 1920), x264(long ? '26' : '24', long ? 2 : 5));
// a film that is small already is kept as it is, if every browser can play it
const kind = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,codec_type,width,height,pix_fmt', '-of', 'json', src])).streams, v = kind.find(s => s.codec_type === 'video'), au = kind.find(s => s.codec_type === 'audio');
if (fs.statSync(out).size >= fs.statSync(src).size*.95 && v.codec_name === 'h264' && v.pix_fmt === 'yuv420p' && Math.max(v.width, v.height) <= 1920 && (!au || au.codec_name === 'aac')) make('', ['-c', 'copy']);
const size = fs.statSync(out).size, listed = Object.values(films).reduce((a, b) => a+b, 0); console.log(`${file}: ${mb(fs.statSync(src).size)} is now ${mb(size)}`);
// videos sent from the admin are not in films.json, so Cloudflare's own count is used when it is higher
const wr = (...a) => execFileSync('npx', ['wrangler', ...a], { cwd: here, encoding: 'utf8' }), bytes = t => { const m = String(t).replace(/,/g, '').match(/^([\d.]+) ?(B|kB|MB|GB|TB)$/); if (!m) stop('Cloudflare did not say how much is stored. Nothing was uploaded'); return m[1]*{ B: 1, kB: 1e3, MB: 1e6, GB: 1e9, TB: 1e12 }[m[2]]; };
const total = dry ? listed : Math.max(listed, bytes(JSON.parse(wr('r2', 'bucket', 'info', 'vznead-films', '--json')).bucket_size));
if (size > EACH) stop(`That is over ${mb(EACH)}, too big for one film. Nothing was uploaded`); if (total+size > MAX) stop(`There is no room left: ${mb(total)} of ${mb(MAX)} is used. Nothing was uploaded`);
if (!dry) { execFileSync('npx', ['wrangler', 'r2', 'object', 'put', 'vznead-films/'+file, '--file', out, '--content-type', 'video/mp4', '--remote'], { stdio: 'inherit', cwd: here }); films[file] = size; fs.writeFileSync(LIST, JSON.stringify(films, null, 2)+'\n'); console.log(`Uploaded. ${mb(total+size)} of ${mb(MAX)} used`); }
