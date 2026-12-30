// The fight modes in play, today beside new (lane/magic-fx): grade-rig's driver and bot with fight.page.js for a camera.
//   node scripts/probes/grade-rig/build.mjs <site>
//   node scripts/probes/magic-fx/fight-film.mjs <site> <out> <karatevs|showdown|duel|mixedcombat> <frames>
// KNOB=fx.auraOne films another switch of the kit's, 0 beside 1.
// Writes <out>/phone-<today|new>-<mode>_<kind><n>-<i>-plus<frames>.jpg, which contact.mjs lays side by side.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), APP = path.resolve(HERE, '../../..'), GRADE = path.join(HERE, '../grade-rig'), [site, out, mode, frames = '1500'] = process.argv.slice(2), PORT = Number(process.env.PORT ?? 4004); fs.mkdirSync(out, { recursive: true });
let src = fs.readFileSync(path.join(GRADE, 'drive.mjs'), 'utf8').replace(/const HERE = .*\n/, `const HERE = ${JSON.stringify(GRADE)};\n`).replace("await ev(fs.readFileSync(path.join(HERE, '../scenery-seat/slam.page.js'), 'utf8'));", `await ev('window.__EACH=' + (process.env.EACH ?? '1')); await ev(fs.readFileSync(${JSON.stringify(path.join(HERE, 'fight.page.js'))}, 'utf8'));`).replace("page.screenshot({ path: f", 'page.screenshot({ path: f');
const drv = path.join(out, `driver-${mode}.mjs`); fs.writeFileSync(drv, src);
const srv = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), site, String(PORT)], { stdio: 'ignore' }); process.on('exit', () => srv.kill()); await new Promise((r) => setTimeout(r, 900));
const run = (tag, on, port) => new Promise((ok) => { const p = spawn(process.execPath, [drv, mode, process.env.BOT ?? 'good', out], { env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', SLAM: '1', KEEP: '1', NODRAW: '1', TAG: tag, FEEL: `${process.env.KNOB ?? 'fx.fightOne'}:${on}`, STOP_AT: String(frames), WALL_S: process.env.WALL_S ?? '100', VIEW: process.env.VIEW ?? '844x390', DPR: '1' }, stdio: ['ignore', 'pipe', 'pipe'] }); let log = ''; p.stdout.on('data', (d) => { log += d; fs.writeFileSync(path.join(out, `${mode}-${tag}.log`), log); }); p.stderr.on('data', (d) => { log += d; }); p.on('close', () => { fs.writeFileSync(path.join(out, `${mode}-${tag}.log`), log); ok(log); }); });
await Promise.all([run('today', 0, PORT), run('new', 1, PORT)]);
for (const tag of ['today', 'new']) { const got = []; for (const n of fs.readdirSync(path.join(out, 'shots'))) { const m = n.match(new RegExp(`^${mode}-${tag}-([a-z]+)@(\\d+)@(\\d+)@(\\d+)\\.jpg$`)); if (!m) continue; got.push(m[1]); fs.renameSync(path.join(out, 'shots', n), path.join(out, `phone-${tag}-${mode}_${m[1]}${m[2]}-${m[3]}-plus${m[4]}.jpg`)); } console.log(mode, tag, [...new Set(got)].join(' ')); }
process.exit(0);
