// SOFT MARKS AND THE PARTY'S ONE GROUND, in a real browser (lane/world-change). Everything is on this machine: the page, and THIS tree's own
// party server (server/netd) under the repo's probe-only `ws` stand-in, with a rig secret. Nothing is deployed and nothing real is joined.
//   npx tsx scripts/probes/world-change/party.mts <outDir> [--job=soft|coast|city|off] [--port=4031]
//   soft   Venice and the city, one page each: world.changeSoft with world.showMoves
//   coast  two pages of one party on the Coast: one freezes, raises and slams; the other's own ground is read back
//   lamps  one page on Palm Key: an old lamp, dark, then woken by light (world.changeReact)
//   city   the same with soft marks in the city;   off = coast on a party server NOT started for it (NETD_GROUND_ON unset)
import { chromium, type Page } from 'playwright-core';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromiumExe } from '../_chromium.mts';
import { signTicket } from '../../../server/netd/src/ticket.ts';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), OUT = path.resolve(process.argv[2] ?? '/tmp/world-change-party'), SITE = path.join(OUT, 'site');
const arg = (k: string, d: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const JOB = arg('job', 'soft'), PORT = Number(arg('port', '4031')), NETD = PORT + 1;
if (!fs.existsSync(path.join(SITE, 'wc.html'))) execFileSync(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/build.mjs'), SITE, 'wc'], { cwd: APP, stdio: 'inherit', env: { ...process.env, ENTRY: '../world-change/party-entry.ts' } });
const kids: ChildProcess[] = [spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), SITE, String(PORT)], { stdio: 'ignore' })];
if (JOB !== 'soft' && JOB !== 'lamps') kids.push(spawn(process.execPath, ['--import', path.join(APP, 'scripts/probes/hoops-online/ws-shim-register.mjs'), '--import', path.join(APP, 'node_modules/tsx/dist/loader.mjs'), 'src/index.ts'], { cwd: path.join(APP, 'server/netd'), stdio: 'inherit', env: { ...process.env, PORT: String(NETD), PARTY_TICKET_SECRET: 'rig-secret', ...(JOB === 'off' ? {} : { NETD_GROUND_ON: '1' }) } }));
const stop = () => { for (const k of kids) { try { k.kill(); } catch { /* gone */ } } }; process.on('exit', stop);
const up = async (u: string) => { for (let i = 0; i < 60; i++) { try { if ((await fetch(u)).ok) return; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 250)); } throw new Error(`no answer: ${u}`); };
await up(`http://127.0.0.1:${PORT}/wc.html`); if (JOB !== 'soft' && JOB !== 'lamps') { await up(`http://127.0.0.1:${NETD}/healthz`); console.log('features', (await (await fetch(`http://127.0.0.1:${NETD}/healthz`)).json()).features); }

const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), errs: string[] = [];
async function open(mode: string, feel: Record<string, number>, q = ''): Promise<Page> {
  const page = await (await browser.newContext({ viewport: { width: 800, height: 450 } })).newPage(); page.on('pageerror', (e) => errs.push(String(e).slice(0, 240)));
  await page.goto(`http://127.0.0.1:${PORT}/wc.html?mode=${mode}&perf=off&feel=${encodeURIComponent(JSON.stringify(feel))}${q}`);
  for (let i = 0; i < 180; i++) {
    const ph = await page.evaluate('window.__phase || ""'); if (ph === 'playing') break; if (ph === 'error') throw new Error(String(await page.evaluate('window.__err')));
    if (ph === 'ready' || ph === 'paused') await page.evaluate(`window.__bus.emit({ t: 'button', btn: 'START', pressed: true }); window.__bus.emit({ t: 'button', btn: 'START', pressed: false })`); await page.waitForTimeout(500);
  }
  // the player's hand: `__cast(slot)`; all four spells; never short of energy
  await page.evaluate(`(() => { const h = window.__host, SP = ['bolt.earth', 'bolt.fire', 'bolt.light', 'bolt.ice']; h.loadout.known.length = 0; h.loadout.known.push(...SP); for (let i = 0; i < 4; i++) h.loadout.equipped[i] = SP[i];
    window.__in = null; h.setInputSource(h.playerId, (i) => { i.move.x = i.move.y = 0; i.camYaw = 0; if (window.__in != null) { i.magic = true; i.magicSlot = window.__in; window.__in = null; } h.player.stats.energy.cur = h.player.stats.energy.max; });
    const s = window.__FEL_DEV__.scene, r = s.render.bind(s); s.render = (...a) => { const c = s.getEngine()._drawCalls, n = c.current; r(...a); window.__dc = c.current - n; }; })()`);
  console.log(mode, 'is', await page.evaluate(`JSON.stringify({ tier: window.__FEL_DEV__.scene.metadata.felTier, soft: !!window.__FEL_DEV__.scene.metadata.felSoftChange, kit: !!window.__FEL_DEV__.scene.metadata.felMagicFx, bolt: !!window.__FEL_DEV__.scene.getMeshByName('adv_bolt_none'), feel: window.__feel })`));
  return page;
}
const FIELD = `(window.__FEL_DEV__.scene.metadata.felSoftChange || {}).field || (window.__FEL_DEV__.scene.metadata.felCoastChange || {}).field`;
const sec = async (p: Page, s: number) => { const t = await p.evaluate('window.__host.tSec') as number; await p.waitForFunction(`window.__host.tSec >= ${t + s}`, null, { timeout: 60000 }); };
const put = (p: Page, x: number, z: number, yaw = Math.PI) => p.evaluate(`(() => { const h = window.__host, a = h.player; a.pos.x = ${x}; a.pos.z = ${z}; a.pos.y = h.world.groundY(${x}, ${z}) ?? 0; a.vel.x = a.vel.y = a.vel.z = 0; a.facingYaw = ${yaw}; h.movement.reset(a.id); })()`);
/** The picture's own camera: over the shoulder of (x, z), looking at the ground ahead (north, -z). */
const look = (p: Page, x: number, z: number) => p.evaluate(`(() => { const s = window.__FEL_DEV__.scene, c = s.activeCamera, V = c.position.constructor, g = window.__host.world.groundY(${x}, ${z}) ?? 0; if (window.__lk) s.onBeforeRenderObservable.remove(window.__lk); window.__lk = s.onBeforeRenderObservable.add(() => { c.position.set(${x} + 3, g + 3.6, ${z} + 5); c.setTarget(new V(${x}, g + 0.3, ${z} - 7)); }); })()`);
const read = (p: Page) => p.evaluate(`(() => { const f = ${FIELD}; return { marks: f ? f.list.map((s) => [s.id.startsWith('me:') ? 'mine' : 'theirs', s.k, +s.x.toFixed(1), +s.z.toFixed(1)]) : null, draws: window.__dc, party: window.__party ? window.__party.getState().status : null }; })()`);
const shot = (p: Page, n: string) => p.screenshot({ path: path.join(OUT, `${JOB}-${n}.jpg`), type: 'jpeg', quality: 80 });
// 2: a machine without a graphics card counts as a phone
const SOFT = { 'world.changeSoft': 2, 'world.showMoves': 1 };

if (JOB === 'soft') {
  for (const [mode, x, z] of [['venice_hub', 40, 10], ['city', 615, 38]] as const) {
    const p = await open(mode, SOFT); await put(p, x, z); await look(p, x, z); await sec(p, 1); const before = await read(p);
    for (const slot of [2, 3, 0]) { await p.evaluate(`window.__in = ${slot}`); await sec(p, 1.6); console.log(mode, slot, JSON.stringify(await read(p))); await shot(p, `${mode}-${slot}`); await put(p, x + (slot === 2 ? 5 : 0), z); await sec(p, 0.3); }
    console.log(mode, 'before', JSON.stringify(before)); await p.close();
  }
} else if (JOB === 'lamps') {
  const p = await open('coast_zone', { 'world.changeReact': 1 }); await put(p, -13, -40); await look(p, -13, -40); await sec(p, 1); await shot(p, 'dark'); console.log(JSON.stringify(await read(p)));
  await p.evaluate('window.__in = 2'); await sec(p, 3); await shot(p, 'lit'); console.log(JSON.stringify(await read(p)), 'lit', await p.evaluate('window.__FEL_DEV__.scene.metadata.felCoastChange.lamps.lit.size'));
} else {
  const mode = JOB === 'city' ? 'city' : 'coast_zone', feel = { 'world.changeShared': 1, ...(JOB === 'city' ? { ...SOFT, 'city.presence': 1 } : {}) };
  const who = (n: string, party: string) => `&netd=${encodeURIComponent(`ws://127.0.0.1:${NETD}/party`)}&ticket=${signTicket({ uid: `uid-${n}`, pub: `pub-${n}`, name: n, adult: true, exp: Date.now() + 3600_000 }, 'rig-secret')}&party=${party}&name=${n}`;
  const a = await open(mode, feel, who('ANA', 'create')); const live = (p: Page) => p.waitForFunction(`window.__party && window.__party.getState().status === 'live'`, null, { timeout: 30000 }); await live(a);
  const b = await open(mode, feel, who('BO', String(await a.evaluate('window.__party.getState().code')))); await live(b);
  const [x, z] = JOB === 'city' ? [615, 38] : [90, 52]; await put(a, x, z); await put(b, x + 2, z - 1); await look(a, x, z); await look(b, x, z); await sec(b, 1);
  for (const slot of JOB === 'city' ? [2, 3] : [0, 1]) { await a.evaluate(`window.__in = ${slot}`); await sec(a, 1.8); }
  await b.evaluate(`window.__in = 2`); await sec(b, 1.8); await sec(a, 0.6);
  console.log('A', JSON.stringify(await read(a))); console.log('B', JSON.stringify(await read(b)));
  // the ground each page's own player stands on, over the same grid
  const grid = (p: Page) => p.evaluate(`(() => { const h = window.__host, o = []; for (let i = -9; i <= 9; i += 0.5) for (let j = -16; j <= 4; j += 0.5) o.push(h.world.groundY(${x} + i, ${z} + j)); return o; })()`) as Promise<number[]>;
  const [ga, gb] = [await grid(a), await grid(b)]; console.log('grid points', ga.length, 'worst difference (m)', Math.max(...ga.map((v, i) => Math.abs(v - gb[i]))).toFixed(4), 'highest', Math.max(...ga).toFixed(2));
  await shot(a, 'A'); await shot(b, 'B');
}
console.log('errors', errs); await browser.close(); stop(); process.exit(0);
