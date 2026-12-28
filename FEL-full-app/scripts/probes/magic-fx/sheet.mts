// Runs sheet.html's `sheet()`: OUT=<dir> SITE=<site> SETS=bolts,area,mind,hits,foes TIER=desktop NIGHT=0 REDUCED=0 npx tsx scripts/probes/magic-fx/sheet.mts
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromiumExe } from '../_chromium.mts';
const E = process.env, APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), OUT = E.OUT!, PORT = Number(E.PORT ?? 4004), TIER = E.TIER ?? 'desktop', NIGHT = E.NIGHT === '1'; fs.mkdirSync(OUT, { recursive: true });
const EL = ['fire', 'water', 'earth', 'wind', 'lightning', 'ice', 'light', 'shadow'], cast: Record<string, number> = { fire: 18, water: 15, earth: 24, wind: 11, lightning: 12, ice: 18, light: 17, shadow: 17 };
const near = { cam: [3.4, 1.9, 0.4], look: [0, 1.05, 2.2] };
const SETS: Record<string, unknown[]> = {
  bolts: EL.map((e) => { const c = 3 + cast[e]; return { name: e, spell: `bolt.${e}`, el: e, dist: 7, at: [c - 3, c + 2, c + 9, c + 19, c + 26, c + 44], look: [0, 1.1, 3.6], cam: [5.4, 2.3, 0.6] }; }),
  surge: EL.map((e) => ({ name: `surge ${e}`, spell: 'partner.surge', el: e, dist: 4.6, at: [18, 26, 34, 46, 62], cam: [4.2, 3.4, -3.6], look: [0, 0.7, 2.6] })),
  wave: EL.map((e) => ({ name: `wave ${e}`, spell: 'partner.burst', el: e, dist: 3.6, at: [30, 38, 46, 58, 76], cam: [5.4, 4.6, -6], look: [0, 0.6, 0.4] })),
  mind: [{ name: 'lift', spell: 'mind.telekinesis', foe: 'skitter', dist: 4, hold: 60, at: [8, 18, 40, 63, 72], ...near }, { name: 'stillness', spell: 'mind.slowTime', dist: 5, hold: 90, at: [5, 16, 50, 88, 96], cam: [4.5, 3.4, -4.5], look: [0, 0.9, 0.8] }, { name: 'ward', spell: 'mind.barrier', dist: 3, at: [9, 20, 28, 50], cam: [2.6, 1.9, -3.2], look: [0, 1, 0.3] }, { name: 'insight', spell: 'mind.foresight', dist: 3, at: [9, 20, 28, 60], cam: [2.4, 2, 3], look: [0, 1.2, 0] }],
  hits: [{ name: 'light', ev: { amount: 8 } }, { name: 'heavy', ev: { amount: 26 } }, { name: 'finisher', ev: { amount: 60, finisher: true } }, { name: 'launch', ev: { amount: 18, launch: true } }, { name: 'blocked', ev: { outcome: 'blocked' } }, { name: 'parried', ev: { outcome: 'parried' } }, { name: 'guard break', ev: { outcome: 'guardBreak' } }, { name: 'dodged', ev: { outcome: 'dodged' } }, { name: 'ko', ko: true }].map((r) => ({ dist: 2.1, at: r.ko ? [8, 16, 28, 44, 60] : [6, 9, 14, 20, 30], ...near, ...r })),
  swings: [{ name: 'swing light', move: 'light', dist: 2, at: [5, 8, 11, 14, 18], ...near }, { name: 'swing heavy', move: 'heavy', dist: 2, at: [8, 12, 16, 20, 26], ...near }],
  fight: [...['light', 'heavy', 'special', 'guard', 'parry', 'break'].flatMap((k) => [false, true].map((on) => ({ name: `${k} ${on ? 'new' : 'today'}`, fight: k, on, dist: 2.1, at: [5, 8, 12, 17, 25], ...near }))), ...['blade', 'staff'].flatMap((b) => [false, true].map((on) => ({ name: `${b} ${on ? 'new' : 'today'}`, blade: b, on, dist: 2.6, at: [9, 12, 15, 18, 22], cam: [2.6, 2.1, 3], look: [0, 1.1, 0.4] })))],
  foes: [{ name: 'caster', foe: 'caster', dist: 8, at: [60, 80, 95, 110, 125, 140], cam: [4.5, 2.4, -1], look: [0, 1.1, 4] }, { name: 'brute', foe: 'brute', dist: 2.6, at: [40, 60, 75, 90, 100, 110], ...near }],
};
SETS.slam = [{ name: 'slam', slam: true, on: false, dist: 4, at: [6, 12, 30, 90], cam: [3, 2.6, 0], look: [0, 0, 4], ko: false }];
const land = (name: string, src: string, kind: string, r: number, stamp: unknown, at: number[], cam = [5, 3.4, -3], look = [0, 0.3, 3]) => ({ name, land: { kind, src, x: 0, y: 0, z: kind === 'path' ? 6 : 3.2, r, stamp }, dist: 14, at, cam, look });
SETS.world = [land('freeze', 'ice', 'path', 2.2, { k: 'floe', r: 2.2, len: 11, yaw: 0 }, [10, 18, 30, 48, 66], [7, 4.6, -4], [0, 0.2, 4.5]), land('raise wall', 'earth', 'raise', 0.35, { k: 'wall', r: 0.35, len: 5, yaw: 0 }, [8, 14, 22, 34, 48]), land('burn', 'fire', 'land', 2.1, null, [10, 24, 50, 90, 124]), land('bloom', 'light', 'land', 2.6, null, [10, 24, 40, 62, 84]), land('slam', 'slam', 'slam', 2.4, null, [7, 12, 20, 30, 42])];
SETS.more = ['slam', 'puff', 'debris', 'blink'].flatMap((m) => [false, true].map((on) => ({ name: `${m} ${on ? 'new' : 'today'}`, ...(m === 'slam' ? { slam: true } : { more: m }), on, dist: 4, at: [7, 12, 18, 26, 36], cam: [4.4, 2.8, -1.4], look: [0, 0.5, 2.6] })));
const server = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), E.SITE!, String(PORT)], { stdio: 'ignore' }); process.on('exit', () => server.kill()); await new Promise((r) => setTimeout(r, 1200));
const b = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 640, height: 480 }, reducedMotion: E.REDUCED === '1' ? 'reduce' : 'no-preference' });
await p.addInitScript('window.__name = (f) => f'); p.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 400))); p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.text().slice(0, 300)); });
await p.goto(`http://127.0.0.1:${PORT}/sheet.html`); p.setDefaultTimeout(400000);
p.on('crash', () => console.log('PAGE CRASHED'));
for (const s of (E.SETS ?? Object.keys(SETS).join(',')).split(',')) { const t = Date.now(); try { const r = await p.evaluate(`window.sheet(${JSON.stringify(E.ROWS ? SETS[s].filter((r) => new RegExp(E.ROWS!).test((r as { name: string }).name)) : SETS[s])}, ${E.W ?? 330}, ${E.H ?? 230}, '${TIER}', ${NIGHT})`) as { url: string; log: unknown }; fs.writeFileSync(path.join(OUT, `${s}-${TIER}${NIGHT ? '-night' : ''}${E.REDUCED === '1' ? '-reduced' : ''}.jpg`), Buffer.from(r.url.split(',')[1], 'base64')); console.log(s, Date.now() - t, 'ms', JSON.stringify(r.log)); } catch (e) { console.log(s, String(e).slice(0, 400)); } }
await b.close(); process.exit(0);
