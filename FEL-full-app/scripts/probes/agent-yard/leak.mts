/**
 * scripts/probes/agent-yard/leak.mts — does the agent yard hand the Venice hub's scene back as it found it?
 *
 * The yard is a GUEST in a scene it does not own, and it is rebuilt from scratch every time the roster changes — a
 * lane appearing or going quiet is enough. So anything it fails to clean up is not leaked once, it is leaked on a
 * loop in a tab left open all day.
 *
 * The browser only hands back NAMES. The counting and the diffing are done here, by lib/babylon/agents/sceneCensus.ts
 * itself, so the module that the guard relies on is the module being exercised rather than a second copy of its idea.
 *
 *   NEXT_DIST_DIR=.next-leak npx next dev -p 3216
 *   npx tsx scripts/probes/agent-yard/leak.mts
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';
/**
 * The census module is imported, not reimplemented, so the guard and the probe cannot drift apart.
 *
 * It has to come in as a namespace: under tsx's ESM loader a .ts module imported from a .mts probe is loaded as CJS,
 * so named imports do not resolve and everything arrives under `.default`. Measured, not guessed — `Object.keys()`
 * on the namespace returns exactly `['default']`. Both shapes are accepted in case that loader behaviour changes.
 */
import * as censusNs from '../../../lib/babylon/agents/sceneCensus.ts';
import type { SceneLike as CensusScene } from '../../../lib/babylon/agents/sceneCensus.ts';
type SceneLike = CensusScene;
const census = ((censusNs as unknown as { default?: typeof censusNs }).default ?? censusNs) as typeof censusNs;

const URL = process.env.YARD_LEAK_URL ?? 'http://127.0.0.1:3216/owner/agent-yard';
const out = join(process.cwd(), '.agent-yard-shots', 'leak');
mkdirSync(out, { recursive: true });

const fail: string[] = [];
const ok = (what: string, pass: boolean, saw?: unknown) => {
  console.log(`${pass ? '  ok  ' : '  FAIL'} ${what}${pass || saw === undefined ? '' : `\n         ${JSON.stringify(saw)}`}`);
  if (!pass) fail.push(what);
};

/** Pulls the names out of the live scene; no counting happens in the page. */
const NAMES = `(() => {
  const s = window.__agentYard.scene;
  const n = (a) => a.map((x) => x.name);
  return {
    meshes: n(s.meshes), materials: n(s.materials), textures: n(s.textures),
    transformNodes: n(s.transformNodes), cameras: n(s.cameras), lights: n(s.lights),
    onPointerObservable: { observers: (s.onPointerObservable.observers || []).map(() => 1) },
    onBeforeRenderObservable: { observers: (s.onBeforeRenderObservable.observers || []).map(() => 1) },
  };
})()`;

type Raw = {
  meshes: string[]; materials: string[]; textures: string[];
  transformNodes: string[]; cameras: string[]; lights: string[];
  onPointerObservable: { observers: number[] };
  onBeforeRenderObservable: { observers: number[] };
};
const asScene = (r: Raw): SceneLike => ({
  meshes: r.meshes.map((name) => ({ name })),
  materials: r.materials.map((name) => ({ name })),
  textures: r.textures.map((name) => ({ name })),
  transformNodes: r.transformNodes.map((name) => ({ name })),
  cameras: r.cameras.map((name) => ({ name })),
  lights: r.lights.map((name) => ({ name })),
  onPointerObservable: r.onPointerObservable,
  onBeforeRenderObservable: r.onBeforeRenderObservable,
});

const browser = await chromium.launch({
  executablePath: chromiumExe(),
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
page.on('console', (m) => { if (m.type() === 'error') fail.push(`console: ${m.text().slice(0, 160)}`); });
await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180_000 });
await page.waitForFunction(() => !!(window as unknown as { __agentYard?: unknown }).__agentYard, { timeout: 180_000 });
await page.waitForTimeout(2500);

// ── stand the yard up, then down, and see what is left ─────────────────────────────────────────────────────────
const mounted = census.censusOf(asScene(await page.evaluate(NAMES) as Raw));
await page.evaluate(`window.__agentYard.yard.dispose()`);
await page.waitForTimeout(300);
const afterDown = census.censusOf(asScene(await page.evaluate(NAMES) as Raw));

const removed = census.censusDiff(mounted, afterDown);

/**
 * THE CHECK THAT ACTUALLY FINDS A LEAK. An earlier version of this probe diffed mounted against stood-down and
 * called "nothing increased" clean — which cannot detect a leak at all: a leaked object's count is the SAME in both
 * censuses, not higher. It passed green while 28 nameplate textures and ~460 materials sat in the hub scene.
 *
 * So the test is direct instead of differential: after the yard has been stood down, NOTHING carrying its own
 * `__agent_` prefix may remain, of any kind. Every object the yard makes is named with that prefix, so this needs no
 * baseline census of a hub that has never had a yard in it — which the page cannot give us anyway, since the yard
 * mounts on load.
 */
const MINE = /^__agent_/;
const survivors: string[] = [];
for (const kind of census.CENSUS_KINDS) {
  for (const [name, count] of Object.entries(afterDown.counts[kind])) {
    if (MINE.test(name) && count > 0) survivors.push(`${count} ${kind}: ${name}`);
  }
}

const total = (c: typeof mounted, k: typeof census.CENSUS_KINDS[number]) =>
  Object.values(c.counts[k]).reduce((a, b) => a + b, 0);
console.log(`\n[mounted]    meshes ${total(mounted, 'meshes')} · materials ${total(mounted, 'materials')}`
  + ` · textures ${total(mounted, 'textures')} · nodes ${total(mounted, 'transformNodes')}`);
console.log(`[stood down] meshes ${total(afterDown, 'meshes')} · materials ${total(afterDown, 'materials')}`
  + ` · textures ${total(afterDown, 'textures')} · nodes ${total(afterDown, 'transformNodes')}`);
console.log(`[survivors]  ${survivors.length === 0 ? 'none' : `${survivors.length} kinds still in the scene`}\n`);

ok('standing the yard down removes the bodies it built',
  removed.changed.some((c) => c.kind === 'meshes' && c.by < 0));
ok('NOTHING the yard made is left in a scene it does not own — no mesh, material, texture or node',
  survivors.length === 0, survivors.slice(0, 12));
ok('the pointer observer count is handed back unchanged', removed.pointerObservers === 0, removed.pointerObservers);

/**
 * Three full cycles. The yard is rebuilt from scratch on every roster change — a lane appearing or going quiet is
 * enough — so "clean once" is not the claim that matters; "clean every time" is. A leak of one plate per rebuild is
 * invisible in a single census and ruinous in a tab left open all day.
 */
const cycles: string[][] = [];
for (let i = 0; i < 3; i += 1) {
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 180_000 });
  await page.waitForFunction(() => !!(window as unknown as { __agentYard?: unknown }).__agentYard, { timeout: 180_000 });
  await page.waitForTimeout(2000);
  await page.evaluate(`window.__agentYard.yard.dispose()`);
  await page.waitForTimeout(250);
  const down = census.censusOf(asScene(await page.evaluate(NAMES) as Raw));
  const left: string[] = [];
  for (const kind of census.CENSUS_KINDS) {
    for (const [name, count] of Object.entries(down.counts[kind])) {
      if (MINE.test(name) && count > 0) left.push(`${count} ${kind}: ${name}`);
    }
  }
  cycles.push(left);
}
ok('three stand-up / stand-down cycles each leave nothing — a roster change cannot accumulate',
  cycles.every((c) => c.length === 0), cycles.map((c) => c.slice(0, 4)));

writeFileSync(join(out, 'census.json'), JSON.stringify({ mounted, afterDown, removed, survivors, cycles }, null, 2));
console.log(`[written] ${join(out, 'census.json')}`);

await browser.close();
console.log(`\n${fail.length === 0 ? 'leak probe: all checks passed' : `leak probe FAILED:\n - ${fail.join('\n - ')}`}`);
if (fail.length) process.exit(1);
