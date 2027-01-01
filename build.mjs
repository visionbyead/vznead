// Builds both sites from the content folder. No packages needed: node build.mjs
//   dist/main    visionbyead.com
//   dist/agency  agency.visionbyead.com
//   dist/admin   the VZN.EAD Admin app
// On Netlify, the variable SITE (main, agency or admin) decides which one goes live, in dist/live.
import fs from 'node:fs'; import path from 'node:path'; import { createHash } from 'node:crypto'; import { fileURLToPath } from 'node:url';
import { measure, pages, prepare, redirects } from './src/pages.mjs';
const root = path.dirname(fileURLToPath(import.meta.url)), C = path.join(root, 'content');
const read = f => JSON.parse(fs.readFileSync(f, 'utf8'));

// for every site: no other website may show it in a frame, and it never asks for the camera, microphone, location or payments
const GUARD = '  X-Frame-Options: DENY\n  Cross-Origin-Opener-Policy: same-origin\n  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()\n';

// the site's own files that the admin needs to show a preview
const PREVIEW = [['dither.js'], ['pages.mjs', 'pages.js'], ['mosaic.js'], ['hero.js'], ['three.js'], ['favicon.svg'], ['client.js', 'site.js'], ['style.css', 'site.css']];
// the admin app: its files as they are, plus a fresh version name for the copy it keeps offline
export const buildAdmin = (out = path.join(root, 'dist', process.env.NETLIFY ? 'live' : 'admin'), connect = '') => {
  const at = read(path.join(C, 'site/site.json')).filmsAt, films = at ? new URL(at).origin : '', A = path.join(root, 'admin/app'); fs.rmSync(out, { recursive: true, force: true }); fs.cpSync(A, out, { recursive: true }); for (const [f, to = f] of PREVIEW) fs.copyFileSync(path.join(root, 'src', f), path.join(out, to));
  // the sizes of every picture and video, so the preview does not have to fetch them all first. Files added later are measured in the app. skip.mjs ignores this list
  const sizes = {}; for (const f of fs.readdirSync(C, { recursive: true })) if (/\.(webp|mp4)$/.test(f)) { const b = fs.readFileSync(path.join(C, f)); sizes[createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex')] = measure(b); } fs.writeFileSync(path.join(out, 'sizes.json'), JSON.stringify(sizes));
  const files = fs.readdirSync(out).filter(f => !['sw.js', '_headers', 'robots.txt'].includes(f)), h = createHash('sha1'); for (const f of [...files.filter(f => f !== 'sizes.json'), 'sw.js']) h.update(fs.readFileSync(path.join(out, f)));
  fs.writeFileSync(path.join(out, 'sw.js'), fs.readFileSync(path.join(out, 'sw.js'), 'utf8').replace('__VERSION__', h.digest('hex').slice(0, 10)).replace('__FILES__', JSON.stringify(['./', ...files.filter(f => f !== 'index.html')])));
  fs.writeFileSync(path.join(out, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
  fs.writeFileSync(path.join(out, '_headers'), `/*\n  Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' blob: data: https://i.ytimg.com; media-src blob:; connect-src 'self' https://api.github.com https://visionbyead.com https://agency.visionbyead.com https://fonts.googleapis.com https://fonts.gstatic.com${films ? ' '+films : ''}${connect}; frame-src 'self' https://cloud.umami.is; worker-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'\n${GUARD}  Cross-Origin-Resource-Policy: same-origin\n  X-Robots-Tag: noindex, nofollow\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n  Cache-Control: no-cache\n`);
  return out;
};

export const build = ({ local = false, log = console.log, bases: given, commit = process.env.COMMIT_REF || '' } = {}) => {
  if (process.env.NETLIFY && process.env.SITE === 'admin') { buildAdmin(); return log('admin: ready'); }
  const bases = given || (local ? { main: 'http://localhost:4180', agency: 'http://localhost:4181' } : { main: 'https://visionbyead.com', agency: 'https://agency.visionbyead.com' });
  const problems = [], sizes = new Map(), site = read(path.join(C, 'site/site.json'));
  const every = fs.readdirSync(path.join(C, 'projects')).filter(d => fs.existsSync(path.join(C, 'projects', d, 'project.json'))).map(id => {
    const p = { id, ...read(path.join(C, 'projects', id, 'project.json')) };
    for (const k of ['title', 'year', 'type', 'cover']) if (!p[k]) problems.push(`${id}: ${k} is missing`);
    if (!/^[a-z0-9-]+$/.test(id)) problems.push(`${id}: the folder name may only use small letters, numbers and dashes`);
    for (const f of p.films || []) if (f.video && (!site.filmsAt || !/^[a-z0-9-]+\.mp4$/.test(f.video))) problems.push(`${id}: the film ${f.video} cannot be played${site.filmsAt ? '' : ', because filmsAt is missing in site.json'}`);
    for (const f of p.films || []) if (f.instagram && !/^[\w-]{5,20}$/.test(f.instagram)) problems.push(`${id}: the Instagram link ${f.instagram} is not right`);
    return p;
  }), { projects, problems: more } = prepare(site, every), hiddenSec = site.agency.filter(a => a.off); problems.push(...more);
  const only = process.env.NETLIFY ? [process.env.SITE || 'main'] : ['main', 'agency'];
  for (const s of only) {
    const out = path.join(root, 'dist', process.env.NETLIFY ? 'live' : s), seen = new Map(); fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
    const put = (rel, data) => { const f = path.join(out, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, data); };
    // copies a file into the site once and returns its address; the address changes when the file does, so browsers can keep it for a year
    const add = (from, to) => { if (seen.has(to)) return seen.get(to); let u = ''; if (!fs.existsSync(from)) problems.push(`Missing file: ${path.relative(root, from)}`); else { const d = fs.readFileSync(from); put(to, d); u = `/${to}?v=${createHash('sha1').update(d).digest('hex').slice(0, 8)}`; } seen.set(to, u); return u; };
    const media = rel => add(path.join(C, rel), 'media/'+rel), asset = n => add(path.join(root, 'src', n), 'assets/'+n);
    const has = rel => fs.existsSync(path.join(C, rel)), size = rel => sizes.get(rel) || (sizes.set(rel, measure(fs.readFileSync(path.join(C, rel)))), sizes.get(rel));
    const list = pages({ which: s, site, projects, bases, media, asset, has, size, local });
    for (const p of list) put(p.url === '/404' ? '404.html' : p.url.slice(1)+'index.html', p.html);
    put('robots.txt', `# Google, Bing and the AI assistants that recommend people for work are all welcome\nUser-agent: *\nAllow: /\n\nSitemap: ${bases[s]}/sitemap.xml\n`);
    put('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${list.filter(p => p.index).map(p => `<url><loc>${bases[s]+p.url}</loc></url>`).join('\n')}\n</urlset>\n`);
    // the browser only runs code from this site, YouTube's player and the visitor counter. Small scripts inside a page are allowed by their exact content
    const inline = new Set(list.flatMap(p => [...p.html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`)));
    const rules = `default-src 'none'; script-src 'self' ${[...inline].join(' ')} https://www.youtube.com https://cloud.umami.is; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: https://i.ytimg.com; media-src 'self'${site.filmsAt ? ' '+new URL(site.filmsAt).origin : ''}; connect-src 'self' https://formspree.io https://gateway.umami.is; frame-src https://www.youtube-nocookie.com https://www.youtube.com https://www.instagram.com; form-action https://formspree.io; manifest-src 'self'; base-uri 'none'; frame-ancestors 'none'`;
    put('_headers', '/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n/media/*\n  Cache-Control: public, max-age=31536000, immutable\n/*\n  Content-Security-Policy: '+rules+'\n'+GUARD+'  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n/version.json\n  Access-Control-Allow-Origin: *\n  Cache-Control: no-store\n');
    put('version.json', JSON.stringify({ commit, at: Date.now() }));
    if (s === 'main') put('_redirects', redirects);
    if (s === 'agency' && hiddenSec.length) put('_redirects', hiddenSec.map(a => `/${a.id}/* / 302`).join('\n')+'\n');
    log(`${s}: ${list.length} pages, ${seen.size} files`);
  }
  if (problems.length) throw Error('The site was not built:\n- '+[...new Set(problems)].join('\n- '));
};
if (process.argv[1] === fileURLToPath(import.meta.url)) try { build(); } catch (e) { console.error(e.message); process.exit(1); }
