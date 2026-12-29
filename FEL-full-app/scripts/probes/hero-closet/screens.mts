// hero-closet: ./screens.tsx in a browser: each screen as it opens, then after a few edits, with what stood there (which body, how many
// spawns, triangles, draws) written beside each picture.
//   PAGE=http://127.0.0.1:3985/screens.html PROFILE=portrait|desktop SIDES=closet:guest:0,closet:guest:3 OUT=<dir> npx tsx scripts/probes/hero-closet/screens.mts
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { chromiumExe } from '../_chromium.mts';
import { answers, PLAYERS } from './players.mts';
const PAGE = process.env.PAGE ?? 'http://127.0.0.1:3985/screens.html', OUT = process.env.OUT ?? '/tmp/hero-screens', PROFILE = process.env.PROFILE ?? 'portrait', SIDES = (process.env.SIDES ?? 'closet:guest:0').split(',');
const VIEW: Record<string, { width: number; height: number; dpr: number; mobile: boolean }> = { desktop: { width: 900, height: 700, dpr: 1, mobile: false }, portrait: { width: 390, height: 560, dpr: 2, mobile: true } };
const EDITS: Record<string, [string, object][]> = {
  closet: [['skin', { face: { skinTone: '#5A351A', eyeColor: '#3A5A7A' } }], ['afro', { face: { hairStyle: 'Afro' } }], ['brows', { face: { brows: 'Thick' } }], ['back', { face: { brows: 'Natural' } }], ['shoes', { wardrobe: { shoes: 'shoes_evo' } }], ['off', { wardrobe: { shoes: 'shoes_flight' } }]],
  tools: [['tap', {}], ['paint', { tab: 'paint' }], ['tap2', {}], ['face', { tab: 'face' }]], bars: [['pullup', { clip: 'ex_pullup' }], ['dip', { clip: 'ex_dip' }], ['plank', { clip: 'ex_plank' }]],
  creator: [['skin', { appearance: { skinTone: '#5A351A' } }], ['jersey', { gear: { paletteJersey: '#B0202A' } }], ['woman', { body: { bodyType: 'female' } }], ['man', { body: { bodyType: 'male' } }], ['tall', { vitals: { heightScale: 104 } }]],
  workouts: [['pushup', { clip: 'ex_squat_thrust' }], ['bench', { clip: 'ex_bench_press' }]], muscles: [['back', { side: 'back' }], ['demo', { view: 'demo' }]], profile: [],
};
fs.mkdirSync(OUT, { recursive: true }); const v = VIEW[PROFILE], t0 = Date.now(), say = (m: string): void => console.log(`[${PROFILE} ${Math.round((Date.now() - t0) / 1000)}s] ${m}`);
const b = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const side of SIDES) {
  const [screen, who, knob] = side.split(':'), tag = side.replaceAll(':', '-') + (process.env.TAG ?? ''), a = answers(PLAYERS[who]);
  const ctx = await b.newContext({ viewport: { width: v.width, height: v.height }, deviceScaleFactor: v.dpr, isMobile: v.mobile, hasTouch: v.mobile });
  await ctx.addInitScript({ content: `window.__ANSWERS = ${JSON.stringify(a)}; window.__name = (f) => f;` });
  await ctx.route('**/api/v1/closet**', (r) => (a.closet ? r.fulfill({ json: a.closet }) : r.fulfill({ status: 401, json: { error: 'x' } }))); await ctx.route('**/api/v1/hero-body**', (r) => r.fulfill({ json: a.body as object }));
  const p = await ctx.newPage(); p.setDefaultTimeout(240000); const got: string[] = [];
  p.on('request', (r) => { const m = /models\/.*\.glb/.exec(r.url()); if (m) got.push(m[0].split('/').pop()!); });
  p.on('pageerror', (e) => say(`${side} pageerror ${e.message.slice(0, 300)}`)); p.on('console', (m) => { if (m.type() === 'error' || /FEL-CHAR\]|FEL-HERO|GATE/i.test(m.text())) say(`${side} ${m.text().slice(0, 400)}`); });
  const shot = async (n: string): Promise<void> => {
    // the bodies settle when none has been added or taken away for 2.5 s
    for (let held = 0, was = '', i = 0; held < 5 && i < 240; i++) { const now = JSON.stringify(await p.evaluate(() => [(window as any).__spawns(), (window as any).__report().length])); held = now === was && now !== '[0,0]' ? held + 1 : 0; was = now; await p.waitForTimeout(500); }
    await p.waitForTimeout(1500); await p.screenshot({ path: `${OUT}/${PROFILE}-${tag}-${n}.jpg`, type: 'jpeg', quality: 90 });
    say(`${side} ${n} spawns ${await p.evaluate(() => (window as any).__spawns())} ${JSON.stringify(await p.evaluate(() => (window as any).__report()))}`);
  };
  try {
    await p.goto(`${PAGE}?screen=${({ tools: 'closet&tab=face', bars: 'workouts' } as Record<string, string>)[screen] ?? screen}&art.heroOne=${knob}${process.env.QS ?? ''}`, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => (window as any).__spawns?.() > 0, null, { polling: 500 });
    if (!['closet', 'creator', 'tools'].includes(screen)) await p.waitForFunction(() => !!(window as any).__stage && (window as any).__stage !== 'loading', null, { polling: 500 });
    await shot('0'); if (screen === 'profile') say(`${side} poster ${JSON.stringify(await p.evaluate(() => (window as any).__poster))}`);
    for (const [n, e] of process.env.EDITS === '0' ? [] : EDITS[screen]) { if (n.startsWith('tap')) { await p.mouse.click(v.width / 2, v.height * 0.42); await p.waitForTimeout(600); say(`${side} ${n} ${JSON.stringify(await p.evaluate(() => (window as any).__tap ?? null))}`); } else await p.evaluate((x) => (window as any).__edit(x), e); await shot(n); }
  } catch (e) { say(`${side} FAILED ${(e as Error).message.slice(0, 400)}`); } finally { say(`${side} files ${got.join(' ')}`); await ctx.close().catch(() => undefined); }
}
await b.close(); process.exit(0);
