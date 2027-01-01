// Netlify asks this before every build. Each time a site goes live costs credits, so a site is only built again when something on it really changed.
// It makes the last published version and the new one, and compares them. Exit 0 means skip, exit 1 means build. If anything is unclear, it builds.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { createHash } from 'node:crypto';
const { SITE = 'main', CONTEXT, CACHED_COMMIT_REF: was, COMMIT_REF: now } = process.env, build = m => { console.log(`${SITE}: building, ${m}`); process.exit(1); };
if (CONTEXT && CONTEXT !== 'production') build('this is a preview');
if (!was || !now || was === now) build('there is nothing to compare with');
// a content update sent from the admin never needs a new admin. New admin code goes live with Trigger deploy, so this only looks at updates sent just now
if (SITE === 'admin') { try { const [at, m] = execFileSync('git', ['log', '-1', '--format=%ct|%s', now]).toString().split('|'); if (m.startsWith('Update: ') && Date.now()/1000-at < 300) { console.log('admin: a content update, skipped'); process.exit(0); } } catch { /* carry on and compare */ } }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'skip-'));
const made = ref => {
  const dir = path.join(tmp, ref); fs.mkdirSync(dir); const tar = path.join(tmp, ref+'.tar'), env = { ...process.env, NETLIFY: 'true', SITE, COMMIT_REF: '' };
  execFileSync('git', ['archive', '-o', tar, ref, 'build.mjs', 'static.mjs', 'netlify.toml', 'src', 'admin', 'content']); execFileSync('tar', ['-xf', tar, '-C', dir]); execFileSync(process.execPath, ['build.mjs'], { cwd: dir, env, stdio: 'ignore' });
  const out = path.join(dir, 'dist/live'), h = createHash('sha1'), add = (base, d) => { for (const f of fs.readdirSync(path.join(base, d), { recursive: true }).sort()) { const p = path.join(base, d, f); if (f !== 'version.json' && f !== 'sizes.json' && fs.statSync(p).isFile()) h.update(f).update(fs.readFileSync(p)); } };
  add(out, '.'); if (SITE === 'admin') add(dir, 'admin/functions'); h.update(fs.readFileSync(path.join(dir, 'netlify.toml'))); return h.digest('hex');
};
let same = false; try { same = made(was) === made(now); } catch (e) { fs.rmSync(tmp, { recursive: true, force: true }); build('the versions could not be compared'); }
fs.rmSync(tmp, { recursive: true, force: true }); if (!same) build('it changed'); console.log(`${SITE}: nothing changed here, skipped`);
