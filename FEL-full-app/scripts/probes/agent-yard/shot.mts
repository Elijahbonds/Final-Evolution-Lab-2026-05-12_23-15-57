#!/usr/bin/env tsx
/**
 * THE AGENT YARD, PHOTOGRAPHED (docs/AGENT-YARD.md). Opens the dev page in headless Chromium, waits for the yard to
 * stand, and saves what it looks like plus what it cost.
 *
 *   npx next dev -p 3210                                   # in another shell
 *   npx tsx scripts/probes/agent-yard/shot.mts [--port 3210] [--out dir]
 *
 * It only looks: it drives the page a visitor could open and writes pictures. Nothing is published or deployed.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';

const argv = process.argv.slice(2);
const arg = (k: string, d: string) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : d);
const port = arg('--port', '3210');
const out = resolve(arg('--out', '.agent-yard-shots'));   // ROOT/.<name>-shots, as every probe here writes
mkdirSync(out, { recursive: true });

// the repo's own browser pick (scripts/probes/_chromium.mts): a probe's numbers only compare on one browser
const browser = await chromium.launch({
  executablePath: chromiumExe(),
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 1680, height: 960 }, deviceScaleFactor: 2 });
const errors: string[] = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));

await page.goto(`http://127.0.0.1:${port}/dev/agent-yard`, { waitUntil: 'domcontentloaded', timeout: 180_000 });
// the readout lists one row per agent once the yard is standing
await page.waitForFunction(() => document.querySelectorAll('li').length > 20, { timeout: 180_000 });
await page.waitForTimeout(4000);

const readout = await page.evaluate(() => {
  const rows = [...document.querySelectorAll('li')].map((li) => li.textContent?.trim() ?? '').filter(Boolean);
  const text = document.body.innerText;
  const stats = /(\d+) draws · (\d+) of them the yard · ([\d.]+) MB tex · (\d+) fps/.exec(text);
  return {
    rows,
    counts: /(\d+) working/.exec(text)?.[0] ?? null,
    summary: text.split('\n').filter((l) => /working|blocked|offline|waiting/.test(l)).slice(0, 3),
    draws: stats ? Number(stats[1]) : null,
    yardDraws: stats ? Number(stats[2]) : null,
    textureMb: stats ? Number(stats[3]) : null,
    fps: stats ? Number(stats[4]) : null,
  };
});

await page.screenshot({ path: join(out, 'yard-from-the-gate.png') });

const press = async (label: string, settle = 2500) => {
  await page.evaluate((l) => {
    [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === l)?.click();
  }, label);
  await page.waitForTimeout(settle);
};

// close enough to read a posture off a body: the lean, the folded arms, the slump
await press('close');
await page.screenshot({ path: join(out, 'yard-close.png') });

// and the whole hub from above, so the yard's place beside the town is visible
await press('map');
await page.screenshot({ path: join(out, 'hub-from-above.png') });

/**
 * THE PLATE GUARD. Every nameplate is drawn dark with light text, so a plate that renders as a near-white slab is
 * broken however it got that way. This is measured off the live material and the drawn canvas rather than off the
 * screenshot, so it does not depend on where the camera happens to be.
 *
 * It exists because the plates rendered as blank white rectangles for several rounds while the texture itself was
 * perfect — the material's emissive colour is ADDED to the emissive texture, not multiplied by it, so a white one
 * washed every plate out. Nothing in a unit test could have seen that.
 */
const plates = await page.evaluate(`(() => {
  const h = window.__agentYard;
  if (!h) return { ok: false, why: 'no yard handle on the page' };
  const ms = h.scene.meshes.filter((m) => m.name.includes('plate_m_'));
  if (!ms.length) return { ok: false, why: 'no plates in the scene' };
  const bad = [];
  for (const m of ms) {
    const mat = m.material, t = mat && mat.emissiveTexture;
    if (!t) { bad.push(m.name + ': no emissive texture'); continue; }
    const e = mat.emissiveColor;
    if (e.r + e.g + e.b > 0.05) bad.push(m.name + ': emissive colour is added to the texture and must stay black, got ' + e.toHexString());
    try {
      // the WHOLE plate's mean brightness, not one pixel: a single sample lands on the text of a long name and
      // reads light by design. A dark plate with light text on it averages well under half.
      const c = t.getContext(), w = t.getSize().width, h = t.getSize().height;
      const d = c.getImageData(0, 0, w, h).data;
      let sum = 0;
      for (let i = 0; i < d.length; i += 4) sum += (d[i] + d[i + 1] + d[i + 2]) / 3;
      const mean = sum / (d.length / 4);
      if (mean > 110) bad.push(m.name + ': plate reads light (mean ' + mean.toFixed(0) + '/255); text will not read on it');
      if (mean < 6) bad.push(m.name + ': plate is blank black (mean ' + mean.toFixed(0) + '/255); nothing was drawn');
    } catch (err) { bad.push(m.name + ': could not read its canvas: ' + err.message); }
  }
  return { ok: bad.length === 0, count: ms.length, bad: bad.slice(0, 5) };
})()`);

writeFileSync(join(out, 'readout.json'), `${JSON.stringify({ ...readout, plates, errors }, null, 2)}\n`);
console.log(JSON.stringify({ ...readout, plates, errors }, null, 2));
await browser.close();
if (!plates.ok) { console.error(`\nplate guard FAILED: ${plates.why ?? (plates.bad ?? []).join('; ')}`); process.exit(1); }
if (errors.length) { console.error(`\n${errors.length} console error(s) — see readout.json`); process.exit(1); }
console.log(`\nplate guard: ${plates.count} plates, all dark with light text.`);
