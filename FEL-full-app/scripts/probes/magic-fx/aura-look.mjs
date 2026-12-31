// The fight modes' aura at phone size, low / middle / full meter, effects at full and at low, today beside new, and what each costs on one frozen frame (aura.page.js).
//   Build grade-rig's page from a copy whose entry.tsx also sets window.__setFeel = setFeelOverride (lib/feel-panel/feel.ts); that page is not this lane's to change.
//   node scripts/probes/magic-fx/aura-look.mjs <site> <out> <karatevs|showdown|duel|mixedcombat>
import { spawnSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), APP = path.resolve(HERE, '../../..'), GRADE = path.join(HERE, '../grade-rig'), [site, out, mode] = process.argv.slice(2), PORT = process.env.PORT ?? '4006'; fs.mkdirSync(out, { recursive: true });
const src = fs.readFileSync(path.join(GRADE, 'drive.mjs'), 'utf8').replace(/const HERE = .*\n/, `const HERE = ${JSON.stringify(GRADE)};\n`).replace("await ev(fs.readFileSync(path.join(HERE, '../scenery-seat/slam.page.js'), 'utf8'));", `await ev(fs.readFileSync(${JSON.stringify(path.join(HERE, 'aura.page.js'))}, 'utf8'));`);
const drv = path.join(out, `aura-${mode}.mjs`); fs.writeFileSync(drv, src);
const srv = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), site, PORT], { stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 900));
const r = spawnSync(process.execPath, [drv, mode, process.env.BOT ?? 'good', out], { env: { ...process.env, PORT, HOST: '127.0.0.1', SLAM: '1', KEEP: '1', NODRAW: '1', TAG: 'aura', FEEL: 'fx.auraOne:0', STOP_AT: process.env.STOP_AT ?? '1420', WALL_S: process.env.WALL_S ?? '300', VIEW: process.env.VIEW ?? '844x390', DPR: '1' }, encoding: 'utf8' });
fs.writeFileSync(path.join(out, `aura-${mode}.log`), r.stdout + r.stderr); srv.kill(); console.log(mode, (r.stdout.match(/SLAM .*/) ?? ['no pictures'])[0]); process.exit(0);
