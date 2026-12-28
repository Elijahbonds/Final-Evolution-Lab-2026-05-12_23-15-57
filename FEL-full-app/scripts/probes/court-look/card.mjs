// court-look (owner 2026-12-26): the Dunk Contest's start card, on the real /play/dunk page (../grade-rig/build.mjs's static site: GameShell, the
// card, the mode). Knob off: no gym chip. Knob on: Venice is what is picked, the gym stands second; tap it, press start, and the hall is what the
// scene holds. Then the same device with the knob back at 0: the beach.
//   node scripts/probes/grade-rig/build.mjs <site>; node scripts/probes/gameplay-clean/serve.mjs 3996 localhost=<site> &
//   PORT=3996 OUT=<dir> node scripts/probes/court-look/card.mjs
import fs from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../../package.json', import.meta.url))('playwright-core');
const OUT = process.env.OUT, PORT = process.env.PORT ?? '3996'; fs.mkdirSync(OUT, { recursive: true });
const exe = process.env.CHROMIUM_EXE ?? process.env.CHROME_PATH ?? ['/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', '/opt/pw-browsers/chromium-1194/chrome-linux/chrome'].find((p) => fs.existsSync(p));
const b = await chromium.launch({ executablePath: exe, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const chips = (p) => p.evaluate(() => [...document.querySelectorAll('button')].map((x) => ({ t: (x.innerText || x.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim(), on: x.getAttribute('aria-pressed') ?? x.getAttribute('aria-checked') })).filter((x) => x.t));
// the pickers sit under the card's Options (startCard.ts)
async function open(p) {
  const o = p.locator('[data-splash-options]'); await o.waitFor({ state: 'visible' }); await p.waitForTimeout(1200);
  if (await o.getAttribute('aria-expanded') !== 'true') await o.click(); await p.locator('button', { hasText: /venice/i }).first().waitFor({ state: 'visible' }); await p.waitForTimeout(400);
}
async function card(ctx, feel, name) {
  const p = await ctx.newPage(); p.setDefaultTimeout(180000); p.on('pageerror', (e) => console.log('pageerror', String(e).slice(0, 200)));
  await p.goto(`http://localhost:${PORT}/index.html?mode=dunk&playtest=1&feel=${encodeURIComponent(feel)}`, { waitUntil: 'load' });
  await open(p); console.log(name, JSON.stringify(await chips(p)));
  await p.screenshot({ path: `${OUT}/card-${name}.png` });
  return p;
}
async function start(p, name) {
  const s = p.locator('button', { hasText: /^\s*(tap to start|start|play|grind)/i }).first(); await s.click({ force: true });
  await p.waitForFunction(() => window.__FEL_DEV__?.scene?.meshes?.some((m) => m.name === 'hoops_gym_floor' || (m.name === 'venue_ground')), null, { polling: 500 });
  await p.waitForTimeout(4000);
  console.log(name, 'plays in', JSON.stringify(await p.evaluate(() => ({ gym: window.__FEL_DEV__.scene.meshes.filter((m) => /^hoops_gym/.test(m.name)).map((m) => m.name), key: localStorage.getItem('fel-dunk-place'), court: localStorage.getItem('fel-court-location') }))));
}
for (const [prof, vp] of [['portrait', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }], ['desktop', { viewport: { width: 1280, height: 720 } }]]) {
  const ctx = await b.newContext(vp);
  try {
    const p0 = await card(ctx, 'dunk.gym:0', `${prof}-off`); await p0.close();
    const p = await card(ctx, 'dunk.gym:1', `${prof}-on`);
    await p.locator('button', { hasText: /the gym/i }).first().click({ force: true }); await p.waitForURL(/location=gym/); await p.screenshot({ path: `${OUT}/card-${prof}-gym.png` }); await open(p); await p.screenshot({ path: `${OUT}/card-${prof}-picked.png` });
    console.log(`${prof}-picked`, JSON.stringify(await chips(p)));
    if (prof === 'portrait') { await start(p, 'gym picked, knob on'); await p.close(); const q = await card(ctx, 'dunk.gym:0', `${prof}-off-after`); await start(q, 'gym picked before, knob off'); }
  } catch (e) { console.log(prof, 'FAILED', String(e).slice(0, 300)); }
  await ctx.close();
}
await b.close();
