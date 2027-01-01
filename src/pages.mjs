// Every page of both sites. Each function returns the HTML of one part, the same parts as the approved design.
// It also runs inside VZN.EAD Admin for the site preview, so it never touches the disk: build.mjs and admin/app/preview.js hand it what it needs.
import './mosaic.js';
// Umami counts visits without cookies. It only runs on the two real addresses, so previews are not counted
const COUNT = '<script defer src="https://cloud.umami.is/script.js" data-website-id="e2c25198-afea-480b-8a3c-04692af36d10" data-domains="visionbyead.com,agency.visionbyead.com" data-do-not-track="true"></script>';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const I = (d, f) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" ${f ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"'}>${d}</svg>`;
const IC = {
  back: I('<path d="M19 12H5m6-6-6 6 6 6"/>'), play: I('<path d="M7 4.500v15l12.500-7.500z"/>', 1),
  instagram: I('<rect x="3.500" y="3.500" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17" cy="7" r=".6" fill="currentColor"/>'),
  whatsapp: I('<path d="M3.500 20.500 5 16.200A8.500 8.500 0 1 1 8 19.200z"/><path d="M9 8.300c-.5 3.200 3.200 7 6.500 6.600l.6-1.800-2-1-1 .9c-1-.4-1.900-1.300-2.300-2.300l.9-1-1-2z" fill="currentColor" stroke="none"/>'),
  tiktok: I('<path d="M13.500 3.500v11.700a3.700 3.700 0 1 1-3.700-3.700M13.500 3.500c.3 2.800 2.300 4.700 5 5"/>'),
  phone: I('<path d="M5 4h4l1.700 4.500L8.400 10a12 12 0 0 0 5.600 5.600l1.500-2.300L20 15v4a1.500 1.500 0 0 1-1.600 1.500C10.500 20 4 13.500 3.500 5.600A1.500 1.500 0 0 1 5 4z"/>'),
  email: I('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7.500 8 6 8-6"/>') };
const LOGO = 'M15 122 66 107V310L178 280V80L230 68V240L135 340 108 346 15 292ZM267 60 397 38 473 118V182L300 206V260L466 234V280L253 314V286L322 158 428 141V80L267 105ZM521 23 640 12 733 90V261L683 264V59L571 66V270L521 274ZM889 10 1078 21V68L940 58V103L1030 108V155L940 149V216L1078 227V273L961 264 889 154ZM1126 28 1234 42 1327 138V309L1276 300V226L1175 210V284L1126 278ZM1175 82 1276 97V216L1222 172 1175 164ZM1391 72 1511 100 1589 200V292L1511 350 1391 322ZM1440 130 1541 156V310L1440 286Z';

// types: the filter name, and what one of them is called
const TYPES = { commercial: ['Commercials', 'Commercial'], fashion: ['Brand/fashion film', 'Brand/fashion film'], event: ['Event highlights', 'Event highlight'], personal: ['Personal', 'Personal'] };
const ROLES = { Editing: /edit/i, 'Sound design': /sound/i, 'Colour grading': /colou?r/i, VFX: /vfx|cgi/i, 'Motion graphics': /motion/i, Directing: /direct/i, AI: /\bAI\b/ };
const keep = s => /^(AI|VFX|CGI)\b/.test(s);
const rolesText = a => { const l = a.map((r, i) => i && !keep(r) ? r[0].toLowerCase()+r.slice(1) : r); return l.length > 1 ? l.slice(0, -1).join(', ')+' and '+l.at(-1) : l[0] || ''; };
const inRoles = p => Object.keys(ROLES).filter(k => p.roles.some(r => ROLES[k].test(r)));

// width and height of a webp picture or an mp4 video, read from the file itself (b: its bytes)
export const measure = b => { const D = new DataView(b.buffer, b.byteOffset, b.byteLength), le = i => b[i] | b[i+1] << 8 | b[i+2] << 16, k = String.fromCharCode(...b.subarray(12, 16)), is = (i, s) => b[i] === s.charCodeAt(0) && b[i+1] === s.charCodeAt(1) && b[i+2] === s.charCodeAt(2) && b[i+3] === s.charCodeAt(3);
  if (is(0, 'RIFF')) return k === 'VP8X' ? [1+le(24), 1+le(27)] : k === 'VP8L' ? [1+(D.getUint32(21, true) & 0x3fff), 1+(D.getUint32(21, true) >> 14 & 0x3fff)] : [D.getUint16(26, true) & 0x3fff, D.getUint16(28, true) & 0x3fff];
  for (let i = b.indexOf(116); i > 3; i = b.indexOf(116, i+1)) if (is(i, 'tkhd')) { const e = i-4+D.getUint32(i-4); if (e > b.length) continue; const w = D.getUint32(e-8)/65536, h = D.getUint32(e-4)/65536; if (w && h) return [w, h]; } return [16, 9]; };

// fills in what a project left out, and takes hidden sections away everywhere. Gives back what shows, and what is wrong
export const prepare = (site, every) => {
  const problems = []; every = every.map(p => ({ roles: [], credits: {}, show: ['about', 'credits', 'selects'], films: [], selects: [], agency: [], focus: '50% 50%', ...p }));
  for (const id of site.home) if (!every.some(p => p.id === id)) problems.push(`Home page: there is no project called ${id}`);
  // agency sections: hidden ones disappear everywhere, and so do the pieces filed under them
  const shown = site.agency.filter(a => !a.off); if (!shown.length) problems.push('At least one agency section has to show');
  for (const a of site.agency) if (!/^[a-z0-9-]+$/.test(a.id) || ['work', 'media', 'assets'].includes(a.id)) problems.push(`Agency section ${a.title}: its address is not allowed`);
  for (const p of every) { for (const x of p.agency) if (!site.agency.some(a => a.id === x.kind)) problems.push(`${p.id}: there is no agency section called ${x.kind}`); p.agency = p.agency.filter(x => shown.some(a => a.id === x.kind)); if (p.home === 'agency' && !p.agency.length) delete p.home; }
  return { projects: every.filter(p => !p.hidden).sort((a, b) => b.order-a.order), problems };
};

export const pages = ({ which, site, projects, bases, media, asset, has, size, local }) => {
  const M = bases.main, A = bases.agency, main = which === 'main', B = bases[which], AG = site.agency.filter(a => !a.off), L = site.links;
  const at = (p, f) => `projects/${p.id}/${f}`;
  // a picture with its smaller copy for phones and thumbnails (name-s.webp)
  const pic = (rel, { alt = '', sizes = '100vw', cls = '', style = '', lazy = true } = {}) => { const u = media(rel); if (!u) return ''; const s = rel.replace(/\.webp$/, '-s.webp'), ok = rel.endsWith('.webp'), [w, h] = ok ? size(rel) : [], set = ok && has(s) ? ` srcset="${media(s)} ${size(s)[0]}w, ${u} ${w}w" sizes="${sizes}"` : '';
    return `<img ${cls ? `class="${cls}" ` : ''}src="${u}"${set}${w ? ` width="${w}" height="${h}"` : ''} alt="${esc(alt)}"${lazy ? ' loading="lazy"' : ' fetchpriority="high"'}${style ? ` style="${style}"` : ''}>`; };
  const SM = '(max-width:700px) 92vw, 50vw';
  // sideways media keeps its own shape; upright media is resized to fill a less tall box
  const shape = (rel, upright = .8) => { if (!rel || !has(rel)) return 16/9; const [w, h] = /\.(mp4|webp)$/.test(rel) ? size(rel) : [16, 9]; return w/h >= 1 ? +(w/h).toFixed(4) : upright; };
  const look = p => p.thumb ? at(p, [].concat(p.thumb)[0]) : at(p, p.cover);

  // links: an empty one is simply not shown
  const so = (k, href, name, txt) => href ? `<a class="so" href="${esc(href)}" ${/^http/.test(href) ? 'target="_blank" rel="noopener me" ' : ''}aria-label="${esc(name)}" title="${esc(name)}">${IC[k]}${txt ? `<span>${esc(txt)}</span>` : ''}</a>` : '';
  const digits = s => s.replace(/[^\d+]/g, ''), wa = L.whatsapp && (/^http/.test(L.whatsapp) ? L.whatsapp : 'https://wa.me/'+digits(L.whatsapp).replace('+', '')), tel = L.phone && 'tel:'+digits(L.phone), mail = L.email && 'mailto:'+L.email;
  const ig = L.instagram && L.instagram2 ? `<details class="igm"><summary class="so" aria-label="Instagram accounts" title="Instagram">${IC.instagram}</summary><div>${so('instagram', L.instagram, L.instagramName || 'Instagram', L.instagramName || 'Instagram')}${so('instagram', L.instagram2, L.instagram2Name || 'Instagram', L.instagram2Name || 'Second account')}</div></details>` : so('instagram', L.instagram || L.instagram2, 'Instagram');
  const foot = () => `<footer><span>© ${new Date().getFullYear()} VZN.EAD, Lagos</span><div class="sos">${ig}${so('whatsapp', wa, 'WhatsApp')}${so('tiktok', L.tiktok, 'TikTok')}${so('phone', tel, 'Call us')}${so('email', mail, 'Email')}</div></footer>`;
  const ways = () => { const a = so('phone', tel, 'Call us', 'Call us')+so('whatsapp', wa, 'WhatsApp', 'WhatsApp')+so('email', mail, 'Email', 'Email'); return `<div class="ways">${a || so('instagram', L.instagram, 'Instagram', 'Message us on Instagram')}</div>`; };
  const bar = (tag, a) => `<nav aria-label="Main"><a href="/" class="hm" aria-label="VZN.EAD home"><svg class="lo" aria-hidden="true"><use href="#L"/></svg>${tag}</a><button class="gl mb" data-menu aria-expanded="false"><span>Menu</span><span aria-hidden="true">Close</span></button><div class="gl ln lq">${a}</div></nav>`;
  const on = (k, x) => k === x ? ' class="on" aria-current="page"' : '';
  const nav = k => main ? bar('', `<a href="/work/"${on(k, 'work')}>Portfolio</a><a href="${A}/">Agency</a><a href="/contact/"${on(k, 'contact')}>Let’s talk</a>`) : bar('<span>Agency</span>', `<a href="/#make">What we make</a><a href="${M}/">Main site</a><a href="/start/" class="on">Start a project</a>`);

  // moving thumbnail under the dot filter, with the glass caption on it
  const mv = (still, clip, pos, more = '') => `<div class="m" ${clip ? `data-v="${[].concat(clip).map(media).join('|')}"` : 'data-i="1"'} data-pos="${pos || '50% 50%'}">${still ? pic(still, { sizes: SM, style: `object-position:${pos || '50% 50%'}` }) : ''}${more}</div>`;
  const card = (p, cap = rolesText(p.roles)) => `<a class="im th" href="/work/${p.id}/" data-type="${esc(TYPES[p.type]?.[0] || '')}" data-roles="${esc(inRoles(p).join('|'))}" data-a="${shape(look(p))}" style="--a:${shape(look(p))}">${pic(at(p, p.cover), { cls: 'a', sizes: SM })}${mv(at(p, p.cover), p.thumb && [].concat(p.thumb).map(f => at(p, f)), p.focus)}<div class="gl dk cap"><h3>${esc(p.title)}</h3><p>${esc(cap)}</p></div></a>`;
  // client.js builds the same rows again after a filter
  const rows = (html, shapes) => `<div class="mz">${mosaic(shapes).map(r => { if (!r.col) return `<div class="rw${r.at.length === 1 ? ' solo' : r.at.every(x => shapes[x] < 1) ? ' up' : ''}">${r.at.map(x => html[x]).join('')}</div>`; const big = html[r.at[r.big]], col = `<div class="sk" style="width:${r.col}">${r.at.filter((_, x) => x !== r.big).map(x => html[x]).join('')}</div>`; return `<div class="rw bg">${r.right ? col+big : big+col}</div>`; }).join('')}</div>`;
  const cards = (l, cap) => rows(l.map(p => card(p, cap && cap(p))), l.map(p => shape(look(p))));
  const level = l => `<div class="mz"><div class="rw${l.length === 1 ? ' solo' : ''}">${l.map(p => card(p)).join('')}</div></div>`;
  const back = (h, t, c = 'bk') => `<a class="gl b ${c}" href="${h}">${IC.back}${t}</a>`;

  // forms: they work without JavaScript too
  const chips = (name, a, one) => `<fieldset><legend class="lb">${name}</legend><div class="ch" style="margin-top:12px">${a.map(x => `<label><input type="${one ? 'radio' : 'checkbox'}" name="${esc(name)}" value="${esc(x)}">${esc(x)}</label>`).join('')}</div></fieldset>`;
  const field = (name, label, type = 'text', auto = '') => `<input class="fd" name="${name}" type="${type}" placeholder="${label}" aria-label="${label}" required maxlength="200"${auto ? ` autocomplete="${auto}"` : ''}>`;
  const form = (cls, subject, body, send) => `<form class="${cls}" action="${esc(site.form)}" method="POST" data-form><input type="hidden" name="_subject" value="${subject}"><input class="hp" type="text" name="_gotcha" tabindex="-1" autocomplete="off" aria-hidden="true">${body}<p class="st" role="status"></p><button class="b k" style="justify-self:start;padding:17px 32px">${send}</button></form>`;
  const SOON = ['This week', 'This month', 'Next month', 'No rush'];
  const ask = (h = 'h2') => `<section class="w" id="ask" style="padding-top:120px;padding-bottom:50px"><div class="ask"><div><${h}${h === 'h1' ? ' style="font-size:clamp(36px,4.2vw,60px)"' : ''}>What should we make?</${h}><p class="s" style="font-size:19px;margin:20px 0 28px;max-width:24em">Pick everything you need. One project can have a video, its reels and its flyers.</p>${ways()}</div>${form('fo', 'New agency request', chips('I need', AG.map(a => a.title))+chips('How often?', ['Just once', 'Every week', 'Every month'], 1)+chips('When do you need it?', SOON, 1)+`<div class="tw" style="margin-top:8px">${field('name', 'Name', 'text', 'name')}${field('contact', 'Email or WhatsApp')}</div><textarea class="fd" name="message" style="height:110px" placeholder="What is it for? Paste any links or references" aria-label="Details" maxlength="5000"></textarea><p class="sum" aria-live="polite">Nothing picked yet.</p>`, 'Send request')}</div></section>`;

  // films play in our own player
  // a video's own name. Without one, it is numbered
  const called = (p, f) => f.title || (p.films.length > 1 ? `Film ${p.films.indexOf(f)+1}` : 'Main film');
  const play = (p, f) => `data-play="${f.at ? esc(f.at) : f.youtube ? esc(f.youtube) : f.video ? esc(site.filmsAt+'/'+f.video) : media(at(p, f.file))}" data-name="${esc(p.films.length > 1 && f.title || p.title)}" data-poster="${media(at(p, f.still || p.cover))}"`;
  const head = (p, bk, sub) => `<section class="hero" style="--d:${p.tint && main ? p.tint : 'var(--g)'}">${pic(at(p, p.cover), { alt: `${p.title}, still from the film`, lazy: false, style: `object-position:${p.focus};view-transition-name:shot` })}<div class="sh"></div>${bk}${p.films[0] ? `<button class="gl pb lq" ${play(p, p.films[0])} aria-label="Play ${esc(p.title)}"><span class="tri"></span></button>` : ''}<div class="w bt"><div><h1>${esc(p.title)}</h1><p style="font-size:20px;margin-top:10px">${esc(sub)}, ${p.year}</p></div></div></section>`;
  const wideStill = (p, f) => { const r = at(p, f.still || p.cover); if (!has(r) || !r.endsWith('.webp')) return true; const [w, h] = size(r); return w > h; };
  // Selects, in their own shapes
  const selects = (p, stills) => { const a = p.show.includes('selects') ? p.selects.filter(s => !stills || !(p.agency || []).some(a => a.clip === s || a.image === s)) : []; if (!a.length) return '';
    return `<section class="w" style="padding-top:96px"><h2 style="margin-bottom:28px">Selects</h2>${rows(a.map((s, i) => `<div class="fr" style="--a:${shape(at(p, s), .5625)}">${s.endsWith('.mp4') ? `<video data-lazy="${media(at(p, s))}" muted loop playsinline preload="none" aria-label="${esc(p.title)}, clip ${i+1}"></video>` : pic(at(p, s), { alt: `${p.title}, still ${i+1}`, sizes: SM })}</div>`), a.map(s => shape(at(p, s), .5625)))}</section>`; };

  // what the page is about, in words, for search and for share cards
  const spec = p => /spec ad/i.test(p.credits.Client || ''), what = p => p.called || (p.home === 'agency-only' && p.agency[0] && { motion: 'motion graphics project', design: 'graphic design project', events: 'event film', social: 'set of social reels', youtube: 'YouTube video', ai: 'AI video', vfx: 'VFX project' }[p.agency[0].kind]) || (spec(p) ? 'spec ad' : { commercial: 'commercial', fashion: 'fashion film', event: 'event film', personal: 'personal film' }[p.type] || 'project'), plain = s => s.toLowerCase().replace(/\W/g, '');
  const desc = p => { const c = (p.credits.Client || '').split(',')[0]; return `${p.title}, a ${p.year} ${what(p)}${c && !spec(p) && plain(c) !== plain(p.title) ? ' for '+c : ''}. ${rolesText(p.roles)} by VZN.EAD, Lagos.`; };
  const address = { '@type': 'PostalAddress', addressLocality: 'Lagos', addressCountry: 'NG' }, areaServed = [{ '@type': 'City', name: 'Lagos' }, { '@type': 'Country', name: 'Nigeria' }, 'Worldwide'];
  const owner = { '@type': 'ProfessionalService', '@id': M+'/#vznead', name: 'VZN.EAD', alternateName: ['VZN EAD', 'Vision by EAD', 'visionbyead'], url: M+'/', image: M+'/media/site/share.jpg', address, areaServed, knowsAbout: ['Video editing', 'Sound design', 'Visual effects', 'Colour grading', 'Motion graphics'], sameAs: [L.instagram, L.instagram2, L.tiktok, 'https://www.youtube.com/@VZNEAD'].filter(Boolean) };
  const agencyOrg = { '@type': 'ProfessionalService', '@id': A+'/#agency', name: 'VZN.EAD Agency', url: A+'/', image: A+'/media/site/share-agency.jpg', parentOrganization: { '@type': 'Organization', '@id': M+'/#vznead', name: 'VZN.EAD', url: M+'/' }, address, areaServed, hasOfferCatalog: { '@type': 'OfferCatalog', name: 'What we make', itemListElement: AG.map(a => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: a.title, description: a.text, url: `${A}/${a.id}/` } })) } };
  const crumbs = (...l) => ({ '@type': 'BreadcrumbList', itemListElement: [['Home', '/'], ...l].map(([name, u], i) => ({ '@type': 'ListItem', position: i+1, name, item: B+u })) });
  const work = (p, url) => { const f = p.films.find(f => f.youtube) || p.films.find(f => f.video), base = { '@id': url+'#work', name: p.title, url, description: p.about || desc(p), contributor: { '@type': 'Organization', '@id': M+'/#vznead', name: 'VZN.EAD' } }, img = B+`/media/projects/${p.id}/share.jpg`; return f && f.uploaded ? { '@type': 'VideoObject', ...base, thumbnailUrl: img, uploadDate: f.uploaded, ...(f.youtube ? { embedUrl: 'https://www.youtube.com/embed/'+f.youtube } : { contentUrl: site.filmsAt+'/'+f.video }) } : { '@type': 'CreativeWork', ...base, image: img, dateCreated: String(p.year), genre: what(p), ...(f && f.youtube ? { sameAs: p.films.filter(f => f.youtube).map(f => 'https://www.youtube.com/watch?v='+f.youtube) } : {}) }; };

  const page = ({ url, title, text, body, cls = '', g = '#07150d', graph = [], share = main ? 'site/share.jpg' : 'site/share-agency.jpg', index = true, canon = B+url, glass = false, pre = '' }) => { title = title.split(' | ').reverse().join(' | '); return ({ url, index: index && canon === B+url, html: `<!DOCTYPE html>
<html lang="en" style="--g:${g}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(text)}">
<link rel="canonical" href="${canon}">
<meta name="robots" content="${index ? 'index,follow,max-image-preview:large,max-video-preview:-1' : 'noindex,follow'}">
<meta property="og:type" content="website"><meta property="og:site_name" content="${main ? 'VZN.EAD' : 'VZN.EAD Agency'}"><meta property="og:locale" content="en_NG">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(text)}"><meta property="og:url" content="${canon}"><meta property="og:image" content="${media(share) && B+'/media/'+share}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="${g}">
<link rel="icon" href="${asset('favicon.svg')}" type="image/svg+xml">
<style>@media(prefers-reduced-motion:no-preference){@view-transition{navigation:auto}}</style>
<script>['pageswap','pagereveal'].forEach(function(n){addEventListener(n,function(e){var t=e.viewTransition;if(t){t.ready.catch(function(){});t.finished.catch(function(){})}})});try{if(!sessionStorage.vznMet){document.documentElement.classList.add('ld');setTimeout(function(){document.documentElement.classList.remove('ld')},5000)}}catch(e){}</script>
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Mona+Sans:wdth,wght@75..125,300..700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${asset('style.css')}">${pre}
<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c')}</script>
</head><body class="${(main ? '' : 'ag ')+cls}"${glass ? ` data-three="${asset('three.js')}" data-hero="${asset('hero.js')}"` : ''}>
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><symbol id="L" viewBox="0 0 1600 360"><path fill-rule="evenodd" d="${LOGO}"/></symbol></svg>
<div id="load" aria-hidden="true"><div><svg viewBox="0 0 1600 360"><use href="#L"/></svg><i><svg viewBox="0 0 1600 360"><use href="#L"/></svg></i></div></div>
<div id="app">${body}</div><div id="ov" role="dialog" aria-modal="true" aria-label="Player"></div>
<script src="${asset('mosaic.js')}" defer></script><script src="${asset('dither.js')}" defer></script><script src="${asset('client.js')}" defer></script>${local ? '' : COUNT}
</body></html>
` }); };
  const loop = `data-v="${media('site/loop.mp4')}" data-vs="${media('site/loop-s.mp4')}"`;
  const lost = nv => page({ url: '/404', title: 'Page not found | VZN.EAD', text: 'This page does not exist.', index: false, cls: main ? '' : 'lt', g: main ? '#07150d' : '#eaf3e6', body: nv+`<main class="w nf"><h1>This page isn’t here.</h1><p style="font-size:20px">It may have moved. Everything we have made is one tap away.</p><a class="b k" href="/work/">See the work</a></main>`+foot() });
  const out = [];

  if (main) {
    const list = projects.filter(p => p.home !== 'agency-only'), by = id => projects.find(p => p.id === id), R = site.reel;
    const logos = hide => `<div class="lg" ${hide ? 'aria-hidden="true"' : ''}>${[0, 1].map(n => site.logos.filter(l => !l.off).map(l => `<img src="${media('site/'+l.file)}" alt="${hide || n ? '' : esc(l.name)}" loading="lazy"${l.white ? ' style="filter:brightness(0) invert(.94)"' : ''}>`).join('')).join('')}</div>`;
    out.push(page({ url: '/', cls: 'hmp', g: '#082015', glass: true, title: 'Video editor, sound designer and VFX artist in Lagos | VZN.EAD', text: 'VZN.EAD edits commercials and fashion films in Lagos, Nigeria. Editing, sound design, VFX and colour grading on films for Martell, Spiro and Native Tea.', graph: [owner, { '@type': 'WebSite', '@id': M+'/#site', url: M+'/', name: 'VZN.EAD', publisher: { '@id': M+'/#vznead' } }],
      body: nav()+`<main><section class="hero top"><h1 class="vh">VZN.EAD, video editing, sound design and VFX in Lagos</h1>${pic('site/loop.webp', { cls: 'dim', lazy: false })}${R.youtube ? `<div class="yb" data-yt="${esc(R.youtube)}"><div id="yb"></div></div>` : ''}<canvas class="gcv" id="gc" data-clip="${media('site/loop.mp4')}" data-clip-s="${media('site/loop-s.mp4')}" data-still="${media('site/loop.webp')}" aria-hidden="true"></canvas><div class="sh"></div><div class="w bt" style="justify-content:flex-end"><button class="gl b lq" data-play="${R.youtube ? esc(R.youtube) : media(R.file)}" data-name="${R.year} reel" data-poster="${media('site/loop.webp')}" style="padding:8px 28px 8px 8px;gap:18px;font-size:19px"><img src="${media('site/reel-button-s.webp')}" alt="" style="width:92px;height:56px;border-radius:99px"><span class="tri"></span>Play ${R.year} reel</button></div></section>
<section class="w" id="work" style="padding-top:80px"><div class="hd"><h2>Selected work</h2><a class="gl b" href="/work/">See more work</a></div>${cards(site.home.map(by).filter(Boolean))}</section>
<section class="mq" aria-label="Brands">${logos()}${logos(true)}</section>
<section class="w" style="padding-top:110px;padding-bottom:50px"><div class="cta"><div class="ctv" ${loop} data-tint>${pic('site/loop.webp')}</div><h2>Got footage?<br>Let’s finish it.</h2><a class="b k" href="/contact/">Start a project</a></div></section></main>`+foot() }));
    out.push(page({ url: '/work/', title: 'Portfolio | VZN.EAD', text: 'Commercials, fashion films and personal films edited, sound designed or finished by VZN.EAD in Lagos. Watch each one and see exactly what we did.', graph: [{ '@type': 'CollectionPage', url: M+'/work/', name: 'Portfolio', isPartOf: { '@id': M+'/#site' } }, crumbs(['Portfolio', '/work/'])],
      body: nav('work')+`<main><section class="w" style="padding-top:150px"><div class="ph"><h1>Portfolio</h1><div id="flt" data-types="${esc(Object.values(TYPES).map(t => t[0]).join('|'))}" data-roles="${esc(Object.keys(ROLES).join('|'))}"></div></div><div id="grid">${cards(list)}</div></section><div style="height:60px"></div></main>`+foot() }));
    out.push(page({ url: '/contact/', title: 'Contact | VZN.EAD', text: 'Tell us about your commercial, fashion film or raw idea. Editing, sound design, VFX, motion graphics and colour grading, from Lagos to anywhere.', graph: [{ '@type': 'ContactPage', url: M+'/contact/', about: { '@id': M+'/#vznead' } }, crumbs(['Contact', '/contact/'])],
      body: nav('contact')+`<main class="ct"><div class="ctv" ${loop} data-tint>${pic('site/loop.webp', { lazy: false })}</div><div class="w two"><div><h1 style="font-size:clamp(44px,6vw,88px)">Tell us about your project.</h1><p style="font-size:20px;margin:26px 0 30px;max-width:24em">A commercial, a fashion film or just a raw idea. We’ll get back to you as soon as possible.</p>${ways()}</div>${form('gl dk fo', 'New project from the website', `<div class="tw">${field('name', 'Name', 'text', 'name')}${field('email', 'Email', 'email', 'email')}</div>`+chips('What do you need?', ['Commercial', 'Fashion film', 'Editing', 'Sound design', 'VFX', 'Motion graphics', 'Colour grading', 'Other'])+chips('When do you need it?', SOON, 1)+`<textarea class="fd" name="message" style="height:130px;margin-top:6px" placeholder="Tell us the idea, and paste any links" aria-label="Message" required maxlength="5000"></textarea>`, 'Send message')}</div></main>`+foot() }));
    for (const p of list) {
      const u = `/work/${p.id}/`, n = q => inRoles(p).filter(r => inRoles(q).includes(r)).length, more = list.filter(q => q !== p).sort((a, b) => n(b)-n(a)).slice(0, 3), cr = Object.entries(p.credits), many = p.films.length > 1;
      out.push(page({ url: u, g: p.tint || '#07150d', canon: (/^agency/.test(p.home) ? A : M)+u, share: at(p, 'share.jpg'), title: `${p.title} | VZN.EAD`, text: p.about ? p.about.slice(0, 155) : desc(p), graph: [work(p, M+u), crumbs(['Portfolio', '/work/'], [p.title, u])],
        body: nav('work')+'<main>'+head(p, back('/work/', 'Portfolio'), TYPES[p.type]?.[1] || '')
        +(many ? `<section class="w" style="padding-top:56px"><h2 style="margin-bottom:26px">${['', '', 'Two', 'Three', 'Four', 'Five', 'Six'][p.films.length] || p.films.length} films</h2><div class="fm">${p.films.map(f => `<div><button class="fr" ${play(p, f)} style="aspect-ratio:${wideStill(p, f) ? '16/9' : '9/16'}" aria-label="Play ${esc(called(p, f))}">${pic(at(p, f.still || p.cover), { sizes: '(max-width:700px) 45vw, 20vw' })}<span class="gl pb sm"><span class="tri"></span></span></button>${f.title ? `<h3>${esc(f.title)}</h3>` : ''}</div>`).join('')}</div></section>` : '')
        +(p.about && p.show.includes('about') ? `<section class="w" style="padding-top:64px"><h2>About the project</h2><p class="abt">${esc(p.about)}</p></section>` : '')
        +(p.show.includes('credits') ? `<section class="w" style="padding-top:56px"><div style="position:relative;border-radius:30px;overflow:hidden"><img src="${media(at(p, p.cover.replace('.webp', '-s.webp')))}" alt="" loading="lazy" style="position:absolute;inset:-60px;width:calc(100% + 120px);height:calc(100% + 120px);filter:blur(50px) saturate(1.4) brightness(.5)"><div class="gl dk cr"><dl>${(cr.length ? cr : [['Project', 'Personal']]).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl><div><p class="q" style="margin-bottom:10px">Roles</p><h2 class="r">${esc(rolesText(p.roles))}</h2></div></div></div></section>` : '')
        +selects(p)+`<section class="w" style="padding-top:110px;padding-bottom:50px"><div class="hd"><h2>More like this</h2><a class="gl b" href="/work/">${IC.back}Back to portfolio</a></div>${level(more)}</section></main>`+foot() }));
    }
    out.push(lost(nav()));
  } else {
    const own = projects.filter(p => p.agency.length), name = k => AG.find(a => a.id === k)?.title || k, made = p => [...new Set(p.agency.map(d => d.kind))].map(name).join(', ');
    // up to four in a row, and the fuller rows come last
    const split = l => { const n = Math.ceil(l.length/4), o = []; let i = 0; for (let r = 0; r < n; r++) { const k = Math.floor((l.length-i)/(n-r)); o.push(l.slice(i, i += k)); } return o; };
    const tile = a => `<a class="tl" href="/${a.id}/" style="--a:${shape(a.clip || a.still, 1.3333)}">${mv(a.still, a.clip)}<div class="tx"><h3>${esc(a.title)}</h3><p>${esc(a.text)}</p></div></a>`;
    out.push(page({ url: '/', g: '#eaf3e6', title: 'Content agency in Lagos: reels, motion graphics, design | VZN.EAD Agency', text: 'YouTube videos, motion graphics, graphic design, AI videos, event films, reels and VFX, made by one team in Lagos.', graph: [agencyOrg, { '@type': 'WebSite', '@id': A+'/#site', url: A+'/', name: 'VZN.EAD Agency', publisher: { '@id': A+'/#agency' } }],
      body: nav()+`<main><section class="hero ahero"><div class="ctv" data-v="${site.agencyHero.map(media).join('|')}">${pic('site/agency.webp', { lazy: false })}</div><div class="sh"></div><div class="w bt"><div><h1>One brand.<br>Every format.</h1><p>YouTube videos, motion, design, reels and events.</p></div></div></section><section class="w" id="make" style="padding-top:80px"><h2 style="margin-bottom:34px">What do you want to see?</h2><div class="mz">${split(AG).map(r => `<div class="rw">${r.map(tile).join('')}</div>`).join('')}</div></section>${ask()}</main>`+foot() }));
    const ALL = { id: 'work', title: 'All work', text: 'Every project, whatever we made for it.', seoText: 'Every project by the VZN.EAD agency in Lagos: event films, social reels, motion graphics, AI videos and VFX.' };
    for (const a of [ALL, ...AG]) {
      const l = a === ALL ? own : own.filter(p => p.agency.some(d => d.kind === a.id)), u = `/${a.id}/`;
      out.push(page({ url: u, cls: 'lt', g: '#eaf3e6', index: !!l.length, title: `${a.title} | VZN.EAD Agency`, text: a.seoText, graph: [...(a === ALL ? [] : [{ '@type': 'Service', name: a.title, serviceType: a.title, description: a.text, url: A+u, provider: { '@id': A+'/#agency', '@type': 'Organization', name: 'VZN.EAD Agency' }, areaServed: 'Lagos, Nigeria' }]), crumbs([a.title, u])],
        body: nav()+`<main><section class="w" style="padding-top:140px">${back('/', 'Agency', 'bi')}<h1 style="margin:26px 0 14px">${esc(a.title)}</h1><p class="s" style="font-size:20px">${esc(a.text)}</p><div class="gl pill" role="group" aria-label="Other kinds of work" style="margin:30px 0 36px;width:fit-content">${[ALL, ...AG].map(x => `<a href="/${x.id}/"${x === a ? ' aria-current="page"' : ''}>${esc(x.title)}</a>`).join('')}</div>${l.length ? cards(l, p => { const n = p.agency.filter(d => d.kind === a.id).length; return a === ALL ? made(p) : `${n} ${n > 1 ? 'pieces' : 'piece'} here, ${p.agency.length} in all`; }) : ''}</section>${ask()}</main>`+foot() }));
    }
    for (const p of own) {
      const u = `/work/${p.id}/`, ks = [...new Set(p.agency.map(d => d.kind))], count = {};
      const one = d => { const v = d.kind === 'social', sh = d.film == null && d.clip ? shape(at(p, d.clip), .5625) : d.film != null ? shape(at(p, p.films[d.film].still || p.cover), .5625) : 1; if (d.image) { count.i = (count.i || 0)+1; return `<button class="im dv fly" data-view="${media(at(p, d.image))}" data-name="${esc(p.title)}"><div class="fp0">${pic(at(p, d.image), { alt: `${p.title}, design ${count.i}`, sizes: '(max-width:700px) 45vw, 25vw' })}</div><h3>Design ${count.i}</h3></button>`; } const film = d.film != null, f = film && p.films[d.film], t = film ? called(p, f) : `Clip ${count.c = (count.c || 0)+1}`; return `<button class="im dv" style="--a:${sh}" ${film ? play(p, f) : v ? `data-reelp="${media(at(p, d.clip))}" data-name="${esc(p.title)}" data-t="${t}" data-a="${sh}"${d.instagram ? ` data-ig="${esc(d.instagram)}"` : ''}` : `data-play="${media(at(p, d.clip))}" data-name="${esc(p.title)}"`}>${film ? mv(at(p, f.still || p.cover), p.films.length > 1 || !p.thumb ? '' : [].concat(p.thumb).map(f => at(p, f)), '', `<span class="gl pg">${IC.play}</span>`) : mv('', at(p, d.clip), '', `<span class="gl pg">${IC.play}</span>`)}<h3>${esc(t)}</h3></button>`; };
      out.push(page({ url: u, g: '#eaf3e6', canon: (/^agency/.test(p.home) ? A : M)+u, share: at(p, 'share.jpg'), title: `${p.title} | VZN.EAD Agency`, text: p.about ? p.about.slice(0, 155) : desc(p), graph: [work(p, A+u), crumbs(['All work', '/work/'], [p.title, u])],
        body: nav()+'<main>'+head(p, back('/work/', 'All work'), name(ks[0]))+`<section class="w" style="padding-top:56px"><div class="ab ${p.about ? '' : 'one'}">${p.about ? `<div><h2>About the project</h2><p class="s ph1">${esc(p.about)}</p></div>` : ''}<dl>${[...Object.entries(p.credits), ['Year', p.year], ['Roles', rolesText(p.roles)]].map(([k, v]) => `<div><dt class="s">${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></div></section><section class="w" style="padding-top:90px"><h2>Deliverables</h2>${ks.map(k => { const l = p.agency.filter(d => d.kind === k); return `<h3 class="gk">${esc(name(k))} <span class="s">${l.length}</span></h3><div class="E ${l.every(d => d.image || d.clip && shape(at(p, d.clip), .5) < 1) ? 'vts' : ''}">${l.map(one).join('')}</div>`; }).join('')}</section>`+selects(p, true)+ask()+'</main>'+foot() }));
    }
    out.push(page({ url: '/start/', cls: 'lt', g: '#eaf3e6', title: 'Start a project | VZN.EAD Agency', text: 'Tell us what you need: a video, its reels, its flyers, or all of them. Once, every week or every month.', graph: [crumbs(['Start a project', '/start/'])], body: nav()+`<main><div style="height:20px"></div>${ask('h1')}</main>`+foot() }));
    out.push(lost(nav()));
  }
  return out;
};

// old addresses keep working, so shared links are not lost
const OLD = { 'Chop&Chill': 'chop-and-chill', GreatEdit: 'greatness', Haneefah: 'haneefah', 'Jan26 BatcaveEdit': 'batcave', JeilDaminaCampaign: 'jeiel-damina', Naija4DWin: 'afcon', Nativetea: 'native-tea', Sosaspec: 'sosa', Spiro: 'spiro', bta: 'block-traders', choplifecan: 'choplife', 'creative-playground-25': 'creative-playground', eniolabadmusandrey: 'eniola-badmus', 'haze-couture': 'haze-couture', martellfilm: 'martell', morningfreshspec: 'morning-fresh', pocoandrey: 'poco-lee', snctfd: 'snctfd', 'sofjo-wedding-party': 'softjo', synthesis: 'synthesis', 'tedx-cu-2025': 'tedx', thefourfilm: 'the-four' };
export const redirects = [['/portfolio', '/work/'], ['/contact.html', '/contact/'], ['/index.html', '/'], ...Object.entries(OLD).map(([o, n]) => ['/pages/'+o.replace(/ /g, '%20'), `/work/${n}/`])].flatMap(([a, b]) => a.endsWith('.html') ? [`${a} ${b} 301`] : [`${a}.html ${b} 301`, `${a} ${b} 301`]).join('\n')+'\n';
