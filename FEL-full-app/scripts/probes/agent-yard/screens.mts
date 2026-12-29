/**
 * scripts/probes/agent-yard/screens.mts — the office's big displays, in a real browser.
 *
 * The suites measure the layout, what a panel says, and what survives a stand-down. What they cannot show is that
 * the wall is actually THERE in the hub's scene, lit, with text on it, and that with the switch off it is not.
 *
 * So this asks the running page, on two servers:
 *   AGENT_OFFICE_SCREENS_ENABLED=1 NEXT_DIST_DIR=.next-screens npx next dev -p 3220
 *   NEXT_DIST_DIR=.next-screens-off npx next dev -p 3221
 *   YARD_SCREENS_URL=... YARD_SCREENS_OFF_URL=... npx tsx scripts/probes/agent-yard/screens.mts
 */

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';

const ON = process.env.YARD_SCREENS_URL ?? 'http://127.0.0.1:3220/owner/agent-yard';
const OFF = process.env.YARD_SCREENS_OFF_URL ?? 'http://127.0.0.1:3221/owner/agent-yard';
const out = join(process.cwd(), '.agent-yard-shots', 'screens');
mkdirSync(out, { recursive: true });

const fail: string[] = [];
const ok = (what: string, pass: boolean, saw?: unknown) => {
  console.log(`${pass ? '  ok  ' : '  FAIL'} ${what}${pass || saw === undefined ? '' : `\n         ${JSON.stringify(saw)}`}`);
  if (!pass) fail.push(what);
};

/** What the page's own handle can tell us about the wall, by name. */
const WALL = `(() => {
  const h = window.__agentYard;
  const scene = h && h.scene;
  if (!scene) return { noScene: true };
  const named = (list) => (list || []).map((x) => x.name).filter((n) => typeof n === 'string' && n.startsWith('__agent_screen'));
  const panels = (scene.meshes || []).filter((m) => /^__agent_screen_\\d+$/.test(m.name));
  return {
    meshes: named(scene.meshes),
    materials: named(scene.materials),
    textures: named(scene.textures),
    panelCount: panels.length,
    positions: panels.map((m) => [Math.round(m.position.x), Math.round(m.position.y), Math.round(m.position.z)]),
    unlit: panels.map((m) => !!(m.material && m.material.disableLighting)),
    emissive: panels.map((m) => !!(m.material && m.material.emissiveTexture)),
    visible: panels.map((m) => m.isEnabled() && m.visibility > 0),
    billboard: panels.map((m) => m.billboardMode),
  };
})()`;

const browser = await chromium.launch({
  executablePath: chromiumExe(),
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
});

try {
  // ── switch ON ────────────────────────────────────────────────────────────────────────────────────────────────
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await page.goto(ON, { waitUntil: 'networkidle', timeout: 120_000 });
  await page.waitForFunction('!!window.__agentYard', null, { timeout: 120_000 });
  await page.waitForTimeout(2500);

  const on = await page.evaluate(WALL) as Record<string, unknown>;
  ok('flag on: the page built a scene', !on.noScene, on);
  ok('flag on: the wall hung its panels', (on.panelCount as number) > 0, on.panelCount);
  ok('flag on: every panel has a material and a texture of its own',
    (on.materials as string[]).length === (on.panelCount as number)
    && (on.textures as string[]).length >= (on.panelCount as number),
    { materials: (on.materials as string[]).length, textures: (on.textures as string[]).length });
  ok('flag on: the panels are at the office’s NORTH end, behind the ranks',
    (on.positions as number[][]).every((p) => p[2] < -100), (on.positions as number[][])[0]);
  ok('flag on: they stand above head height, not on the floor',
    (on.positions as number[][]).every((p) => p[1] > 2), (on.positions as number[][]).map((p) => p[1]));
  ok('flag on: a display emits its own light rather than reading as a painted board',
    (on.unlit as boolean[]).every(Boolean) && (on.emissive as boolean[]).every(Boolean));
  ok('flag on: every panel is actually drawn', (on.visible as boolean[]).every(Boolean));
  // The bug a screenshot found and this probe had missed: a panel facing away is still "visible, lit and in place",
  // and shows its text backwards. 2 is BILLBOARDMODE_Y — turned to the room about the vertical, like the name tags.
  ok('flag on: the panels turn to face the room', (on.billboard as number[]).every((b) => b === 2), on.billboard);

  await page.screenshot({ path: join(out, 'wall-on.png') });

  // the wall must survive the page's own refresh without growing
  const before = (on.textures as string[]).length;
  await page.waitForTimeout(32_000);                    // the page re-reads git every 30s
  const after = await page.evaluate(WALL) as Record<string, unknown>;
  ok('flag on: a live refresh does not grow the wall',
    (after.textures as string[]).length === before,
    { before, after: (after.textures as string[]).length });
  ok('flag on: and the panels are still there after it', (after.panelCount as number) === on.panelCount);
  await page.screenshot({ path: join(out, 'wall-after-refresh.png') });
  await page.close();

  // ── switch OFF ───────────────────────────────────────────────────────────────────────────────────────────────
  const off = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await off.goto(OFF, { waitUntil: 'networkidle', timeout: 120_000 });
  await off.waitForFunction('!!window.__agentYard', null, { timeout: 120_000 });
  await off.waitForTimeout(2500);
  const offState = await off.evaluate(WALL) as Record<string, unknown>;
  ok('flag off: NO panel exists at all', (offState.panelCount as number) === 0, offState.panelCount);
  ok('flag off: and nothing of the wall’s is in the scene under any name',
    (offState.meshes as string[]).length === 0
    && (offState.materials as string[]).length === 0
    && (offState.textures as string[]).length === 0, offState);
  await off.screenshot({ path: join(out, 'wall-off.png') });
  await off.close();
} finally {
  await browser.close();
}

console.log(fail.length ? `\nscreens probe: ${fail.length} FAILED` : '\nscreens probe: all checks passed');
if (fail.length) process.exit(1);
