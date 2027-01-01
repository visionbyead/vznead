// Preview on this computer: node serve.mjs, then open http://localhost:4180 (main) or http://localhost:4181 (agency).
// It rebuilds when something in content or src changes.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { spawnSync } from 'node:child_process'; import { serve } from './static.mjs';
const root = path.dirname(fileURLToPath(import.meta.url));
const make = () => spawnSync(process.execPath, ['-e', `import(${JSON.stringify('file://'+encodeURI(path.join(root, 'build.mjs')))}).then(m => m.build({ local: true })).catch(e => { console.error(e.message); process.exit(1); })`], { stdio: 'inherit' });
make(); let t; for (const d of ['content', 'src']) fs.watch(path.join(root, d), { recursive: true }, () => { clearTimeout(t); t = setTimeout(make, 400); });
for (const [s, port] of [['main', 4180], ['agency', 4181]]) serve(path.join(root, 'dist', s), port).on('listening', () => console.log(`${s}: http://localhost:${port}`));
