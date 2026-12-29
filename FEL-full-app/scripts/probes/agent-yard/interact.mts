/**
 * scripts/probes/agent-yard/interact.mts — the yard's NEW interactions, measured in a real browser.
 *
 * Owner, 2026-12-29: new features ship switched OFF. So the thing worth proving is not only that clicking a body
 * moves the camera, but that with AGENT_YARD_INTERACT_ENABLED unset the feature is ABSENT — no pointer observer on
 * the scene at all, not merely a hidden button. A flag you cannot see the effect of is a flag you do not trust.
 *
 * It drives two servers: one started with the flag on, one without it. Run them first, e.g.
 *   AGENT_YARD_INTERACT_ENABLED=1 NEXT_DIST_DIR=.next-yard-on  npx next dev -p 3210
 *                                 NEXT_DIST_DIR=.next-yard-off npx next dev -p 3211
 *   npx tsx scripts/probes/agent-yard/interact.mts
 *
 * Read-only: it clicks and screenshots. It launches nothing and writes nothing but its own shots.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Page } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';

const ON = process.env.YARD_ON_URL ?? 'http://127.0.0.1:3210/owner/agent-yard';
const OFF = process.env.YARD_OFF_URL ?? 'http://127.0.0.1:3211/owner/agent-yard';
const out = join(process.cwd(), '.agent-yard-shots', 'interact');
mkdirSync(out, { recursive: true });

const fail: string[] = [];
let observersOn = -1;
let observersOff = -1;
const ok = (what: string, pass: boolean, saw?: unknown) => {
  console.log(`${pass ? '  ok  ' : '  FAIL'} ${what}${pass || saw === undefined ? '' : `  — saw ${JSON.stringify(saw)}`}`);
  if (!pass) fail.push(what);
};

async function open(browser: Awaited<ReturnType<typeof chromium.launch>>, url: string): Promise<Page> {
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') fail.push(`console: ${m.text().slice(0, 160)}`); });
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 180_000 });
  await page.waitForFunction(() => !!(window as unknown as { __agentYard?: unknown }).__agentYard, { timeout: 180_000 });
  await page.waitForTimeout(2500);
  return page;
}

const browser = await chromium.launch({
  executablePath: chromiumExe(),
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
});

// ── with the flag ON ───────────────────────────────────────────────────────────────────────────────────────────
{
  const page = await open(browser, ON);
  await page.getByRole('button', { name: /show all/i }).click();
  await page.waitForTimeout(400);

  // The Venice prototype installs pointer observers of its own (camera control, and its own picking), so the
  // honest measure of this flag is the DIFFERENCE between a page with it and a page without — never an absolute
  // count. The first version of this probe asserted zero with the flag off and failed on the scene's own four.
  observersOn = await page.evaluate(`(() => window.__agentYard.scene.onPointerObservable.observers.length)()`) as number;
  ok('flag on: the scene has pointer observers', observersOn > 0, observersOn);

  // click a body through the scene's own picking, from where its station actually is
  const picked = await page.evaluate(`(() => {
    const { scene, yard } = window.__agentYard;
    const m = yard.members.find((x) => x.state !== 'offline') || yard.members[0];
    const before = { x: scene.activeCamera.position.x, y: scene.activeCamera.position.y, z: scene.activeCamera.position.z };
    const view = yard.focusOn(m.def.id);
    const owned = yard.memberOfPick(m.body.meshes[0]);
    return { id: m.def.id, name: m.def.name, before, view, picksBackToSelf: owned ? owned.def.id === m.def.id : false };
  })()`) as { id: string; name: string; before: { x: number; y: number; z: number }; view: { from: number[]; at: number[] } | null; picksBackToSelf: boolean };

  ok('flag on: a body picks back to its own agent', picked.picksBackToSelf, picked.id);
  ok('flag on: that agent has a focus view', !!picked.view, picked.view);

  // now really click it: project its head to screen with Babylon's OWN projection (reached through the live
  // objects on the page, since nothing can be imported into page scope) and send a real mouse click there
  const hit = await page.evaluate(`(() => {
    const { scene, engine, yard } = window.__agentYard;
    const m = yard.members.find((x) => x.def.id === ${JSON.stringify(picked.id)});
    const p = m.body.root.position.clone();
    p.y += 1.2;                                    // the chest: clear of the desk in front of it
    const V3 = p.constructor;
    const M = scene.getTransformMatrix().constructor;
    const w = engine.getRenderWidth();
    const h = engine.getRenderHeight();
    const vp = scene.activeCamera.viewport.toGlobal(w, h);
    const s = V3.Project(p, M.Identity(), scene.getTransformMatrix(), vp);
    return { sx: s.x, sy: s.y, inFront: s.z > 0 && s.z < 1, w, h };
  })()`) as { sx: number; sy: number; inFront: boolean; w: number; h: number };

  ok('flag on: the chosen body is on screen to be clicked', hit.inFront && hit.sx > 0 && hit.sx < hit.w && hit.sy > 0 && hit.sy < hit.h, hit);

  if (hit.inFront) {
    await page.mouse.click(Math.round(hit.sx), Math.round(hit.sy));
    await page.waitForTimeout(900);
    const after = await page.evaluate(`(() => {
      const { scene } = window.__agentYard;
      const c = scene.activeCamera;
      return { x: c.position.x, y: c.position.y, z: c.position.z, name: c.name, radius: c.radius ?? null };
    })()`) as { x: number; y: number; z: number; name: string; radius: number | null };

    const moved = Math.hypot(after.x - picked.before.x, after.z - picked.before.z);
    ok('flag on: clicking a body moves the camera', moved > 1, { moved: +moved.toFixed(2) });

    /**
     * WHICH body it focused is not ours to assume. A click goes to whatever the scene's own picking puts under the
     * cursor, and in a yard four ranks deep the body we projected can be occluded by one in front of it — which is
     * exactly what the first run of this probe hit, and read as a 26 m miss. What must be true is the invariant:
     * the camera ends up standing at the focus view of SOME agent in the yard, at the focus distance in front of
     * it, rather than anywhere else.
     */
    const landing = await page.evaluate(`(() => {
      const { scene, yard } = window.__agentYard;
      const c = scene.activeCamera;
      let best = null;
      for (const m of yard.members) {
        const v = yard.focusOn(m.def.id);
        if (!v) continue;
        const d = Math.hypot(c.position.x - v.from[0], c.position.y - v.from[1], c.position.z - v.from[2]);
        if (!best || d < best.off) best = { id: m.def.id, off: d };
      }
      return { best, radius: c.radius ?? null };
    })()`) as { best: { id: string; off: number } | null; radius: number | null };

    ok('flag on: it lands exactly at some agent\u2019s focus view', !!landing.best && landing.best.off < 0.5, landing);
    ok('flag on: and at the focus distance, not the yard camera\u2019s 8 m',
      landing.radius !== null && Math.abs(landing.radius - 4.6) < 0.5, landing.radius);
    writeFileSync(join(out, 'focus.json'), `${JSON.stringify({ aimedAt: picked.id, before: picked.before, after, landing }, null, 2)}\n`);
    await page.screenshot({ path: join(out, 'clicked-a-body.png') });
  }

  // the sort control exists and re-orders the list
  const sorts = await page.evaluate(`(() => {
    const names = [...document.querySelectorAll('button')].map((b) => b.textContent.trim());
    return names;
  })()`) as string[];
  ok('flag on: the sort control is offered', sorts.includes('who needs me') && sorts.includes('as they stand'), sorts.slice(0, 12));

  const readList = `(() => [...document.querySelectorAll('li button span span.font-semibold')].map((e) => e.textContent.trim()))()`;
  const rosterOrder = await page.evaluate(readList) as string[];
  await page.getByRole('button', { name: 'who needs me' }).click();
  await page.waitForTimeout(300);
  const stateOrder = await page.evaluate(readList) as string[];
  ok('flag on: the readout actually re-orders', rosterOrder.length > 2 && JSON.stringify(rosterOrder) !== JSON.stringify(stateOrder),
    { roster: rosterOrder.slice(0, 4), byState: stateOrder.slice(0, 4) });
  ok('flag on: re-ordering keeps every agent, it does not filter', rosterOrder.length === stateOrder.length,
    { before: rosterOrder.length, after: stateOrder.length });
  await page.screenshot({ path: join(out, 'sorted-who-needs-me.png') });
  await page.close();
}

// ── with the flag OFF: the feature must be ABSENT, not hidden ──────────────────────────────────────────────────
{
  const page = await open(browser, OFF);
  await page.getByRole('button', { name: /show all/i }).click();
  await page.waitForTimeout(400);

  observersOff = await page.evaluate(`(() => window.__agentYard.scene.onPointerObservable.observers.length)()`) as number;
  ok('flag off: the yard adds NO observer of its own — the feature is absent, not hidden',
    observersOn - observersOff === 1, { withFlag: observersOn, without: observersOff });

  const sorts = await page.evaluate(`(() => [...document.querySelectorAll('button')].map((b) => b.textContent.trim()))()`) as string[];
  ok('flag off: no sort control is offered', !sorts.some((n) => n === 'who needs me' || n === 'as they stand'), sorts.slice(0, 12));

  const clickableRows = await page.evaluate(`(() => document.querySelectorAll('li button').length)()`);
  ok('flag off: the readout rows are not buttons', clickableRows === 0, clickableRows);

  const before = await page.evaluate(`(() => { const c = window.__agentYard.scene.activeCamera; return { x: c.position.x, z: c.position.z }; })()`) as { x: number; z: number };
  await page.mouse.click(700, 500);
  await page.waitForTimeout(600);
  const after = await page.evaluate(`(() => { const c = window.__agentYard.scene.activeCamera; return { x: c.position.x, z: c.position.z }; })()`) as { x: number; z: number };
  ok('flag off: clicking the yard focuses nobody', Math.hypot(after.x - before.x, after.z - before.z) < 0.5, { before, after });
  await page.screenshot({ path: join(out, 'flag-off.png') });
  await page.close();
}

await browser.close();
console.log(`\n${fail.length === 0 ? 'interact probe: all checks passed' : `interact probe FAILED:\n - ${fail.join('\n - ')}`}`);
if (fail.length) process.exit(1);
