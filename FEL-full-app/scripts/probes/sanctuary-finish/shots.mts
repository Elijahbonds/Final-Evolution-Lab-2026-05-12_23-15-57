// SANCTUARY-FINISH pictures (lane/sanctuary-finish, 2026-12-17): the evidence JPGs for the two doors and the race, on a phone (390 × 844)
// from the pages ./build.mjs builds (served by ./run.sh on BASE):
//   door-end-card.jpg       the Adventure's chapter end card with "Visit the Sanctuary" (cards.html?card=end, the real component)
//   door-coast-card.jpg     the Coast's gate card (cards.html?card=gate, the real component)
//   door-coast-sign.jpg     the gate sign by the Landing in the real Coast (zonegate.html, the player run toward it)
//   door-coast-at-gate.jpg  the same, the player in its ring: the card offers the Sanctuary
//   race-line-up.jpg        the Garden run's runners on the start line, the 3, 2, 1 (garden.html, the fullest garden, sideways)
//   race-off.jpg            a second after the off (sideways)
//   race-running.jpg        runners on the far straight across the view (sideways)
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
const phone = async (dpr = 2, sideways = false) => (await browser.newContext({ viewport: sideways ? { width: 844, height: 390 } : { width: 390, height: 844 }, deviceScaleFactor: dpr, isMobile: true, hasTouch: true })).newPage();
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

  // the gate in the real Coast: walk from the Landing's arrival straight at the sign and stop (the camera settles behind you, the sign
  // ahead: its label over the page), then walk on into its ring and stop (the card). The probe's walk never stops by itself.
  for (const [file, stopM] of [['door-coast-sign.jpg', 15], ['door-coast-at-gate.jpg', 1.5]] as const) {
    const page = await phone(1);
    await page.goto(`${BASE}/zonegate.html?drive=85,19`);
    await page.waitForFunction((m) => { const w = window as unknown as { __coast?: () => { x: number; z: number } | null; __drive?: (t: null) => void }; const s = w.__coast?.(); if (!s || Math.hypot(s.x - 85, s.z - 19) > m) return false; w.__drive?.(null); return true; }, stopM, { timeout: 400000 });
    await page.waitForTimeout(2500);
    report[file] = await page.evaluate(() => {
      const w = window as unknown as { __coast: () => { x: number; z: number } }; const s = w.__coast();
      const sign = document.querySelector('[data-testid="coast-sanctuary-sign"]') as HTMLElement | null;
      return { x: s.x, z: s.z, sign: sign ? { display: sign.style.display, transform: sign.style.transform } : null, card: !!document.querySelector('[data-testid="coast-to-sanctuary"]') };
    });
    await shot(page, file);
    await page.close();
  }

  // the race in the garden, sideways (the start line is left of the garden's opening view): the line-up (the count), the off, and the
  // runners on the far straight across the view ((-12, 5) to (6, 4)), the leader past the middle
  {
    const page = await phone(1, true);
    await page.goto(`${BASE}/garden.html?seed=1&met=all&race=1&feel=${encodeURIComponent(JSON.stringify({ 'sanctuary.exhibitionsOn': 1 }))}`);
    type S = { race: { phase: string; t: number } | null; dwellers: Array<{ act: string; x: number; z: number }> } | null;
    const phase = (want: string, minT = 0) => page.waitForFunction(([w, t]) => { const s = (window as unknown as { __sanct: () => S }).__sanct(); return !!s?.race && s.race.phase === w && s.race.t >= (t as number); }, [want, minT], { timeout: 400000 });
    await phase('count', 1.2);
    await shot(page, 'race-line-up.jpg');
    await phase('run', 1);
    await shot(page, 'race-off.jpg');
    report.race = await page.evaluate(() => (window as unknown as { __sanct: () => unknown }).__sanct());
    await page.waitForFunction(() => { const s = (window as unknown as { __sanct: () => S }).__sanct(); return !!s && s.dwellers.filter((d) => d.act === 'race' && d.z > 2.5 && d.x > -10 && d.x < 6).length >= 2; }, null, { timeout: 400000 }).catch(() => { report.runningMissed = true; });
    await shot(page, 'race-running.jpg');
    report.running = await page.evaluate(() => (window as unknown as { __sanct: () => S }).__sanct()?.dwellers.map((d) => [d.act, +d.x.toFixed(1), +d.z.toFixed(1)]));
    await page.close();
  }
} catch (e) {
  report.error = String(e).slice(0, 400);
  console.log('ERROR', report.error);
} finally {
  await browser.close();
  fs.writeFileSync(path.join(OUT, 'shots.json'), JSON.stringify(report, null, 2));
}
