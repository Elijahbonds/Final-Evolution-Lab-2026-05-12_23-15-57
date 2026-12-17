// SANCTUARY-FINISH pictures (lane/sanctuary-finish, 2026-12-17): the evidence JPGs for the two doors and the race, on a phone (390 × 844)
// from the pages ./build.mjs builds (served by ./run.sh on BASE):
//   door-end-card.jpg       the Adventure's chapter end card with "Visit the Sanctuary" (cards.html?card=end, the real component)
//   door-coast-card.jpg     the Coast's gate card (cards.html?card=gate, the real component)
//   door-coast-sign.jpg     the gate sign by the Landing in the real Coast (zone.html, the player run up to it)
//   race-line-up.jpg        the Garden run's runners on the start line, the 3, 2, 1 (garden.html, the fullest garden)
//   race-off.jpg            a second after the off
import { chromium, type Page } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { chromiumExe } from '../_chromium.mts';

const OUT = process.env.OUT ?? '/tmp/sanctuary-finish/shots';
const BASE = process.env.BASE ?? 'http://127.0.0.1:3927';
fs.mkdirSync(OUT, { recursive: true });
const report: Record<string, unknown> = {};
const shot = async (page: Page, name: string) => { const f = path.join(OUT, name); await page.screenshot({ path: f, type: 'jpeg', quality: 82 }); console.log('wrote', f); };
const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const phone = async (dpr = 2) => (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: dpr, isMobile: true, hasTouch: true })).newPage();
try {
  for (const card of ['end', 'gate'] as const) {
    const page = await phone();
    await page.goto(`${BASE}/cards.html?card=${card}`);
    await page.waitForFunction(() => (window as unknown as { __ready?: boolean }).__ready === true, null, { timeout: 60000 });
    await page.waitForTimeout(500);
    report[card] = await page.locator(card === 'end' ? '[data-testid="story-end-sanctuary"]' : '[data-testid="coast-to-sanctuary"]').getAttribute('href').catch(() => null);
    await shot(page, card === 'end' ? 'door-end-card.jpg' : 'door-coast-card.jpg');
    await page.close();
  }

  // the gate sign in the real Coast: run from the Landing's arrival to just short of the sign, facing it
  {
    const page = await phone(1);
    await page.goto(`${BASE}/zone.html?drive=80,20.5`);
    await page.waitForFunction(() => { const w = window as unknown as { __coast?: () => { x: number } | null }; const s = w.__coast?.(); return !!s && s.x > 79; }, null, { timeout: 400000 });
    await page.waitForTimeout(2500);
    report.coast = await page.evaluate(() => { const w = window as unknown as { __coast: () => { x: number; z: number } }; const s = w.__coast(); return { x: s.x, z: s.z }; });
    await shot(page, 'door-coast-sign.jpg');
    await page.close();
  }

  // the race in the garden: the line-up (the count) and the off
  {
    const page = await phone(1);
    await page.goto(`${BASE}/garden.html?seed=1&met=all&race=1&feel=${encodeURIComponent(JSON.stringify({ 'sanctuary.exhibitionsOn': 1 }))}`);
    const phase = (want: string, minT = 0) => page.waitForFunction(([w, t]) => { const s = (window as unknown as { __sanct: () => { race: { phase: string; t: number } | null } | null }).__sanct(); return !!s?.race && s.race.phase === w && s.race.t >= (t as number); }, [want, minT], { timeout: 400000 });
    await phase('count', 1.2);
    await shot(page, 'race-line-up.jpg');
    await phase('run', 1);
    await shot(page, 'race-off.jpg');
    report.race = await page.evaluate(() => (window as unknown as { __sanct: () => unknown }).__sanct());
    await page.close();
  }
} catch (e) {
  report.error = String(e).slice(0, 400);
  console.log('ERROR', report.error);
} finally {
  await browser.close();
  fs.writeFileSync(path.join(OUT, 'shots.json'), JSON.stringify(report, null, 2));
}
