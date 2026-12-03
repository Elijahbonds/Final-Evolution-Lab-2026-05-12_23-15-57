// lane/skinned-count: WHO are the skinned bodies? For each mode, as a phone (the sweep's profile, no throttle: this reads the scene,
// not the time), after a few seconds of play: every skeleton a visible mesh is skinned by, its body group (lib/babylon/core/skinnedBodies),
// its first bone's transform node, and the meshes on it (name, the chain of parents, the world position, the material).
//   PAGE=http://127.0.0.1:3996/sc.html MODES=venice_hub OUT=<dir> npx tsx scripts/probes/skinned-count/census.mts   (inside run.sh's hold)
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { chromiumExe } from '../_chromium.mts';
import * as sbNs from '../../../lib/babylon/core/skinnedBodies.ts';
const { SKINNED_BODY_GROUPS_JS } = ((sbNs as unknown as { default?: typeof sbNs }).default ?? sbNs);

const PAGE = process.env.PAGE ?? 'http://127.0.0.1:3996/sc.html';
const MODES = (process.env.MODES ?? 'venice_hub').split(',').filter(Boolean);
const OUT = process.env.OUT ?? '/tmp/skinned-census';
const PLAY_MS = Number(process.env.PLAY_MS ?? 4000);
fs.mkdirSync(OUT, { recursive: true });

const CENSUS = `(() => {
  const scene = window.__FEL_DEV__.scene;
  const groups = (${SKINNED_BODY_GROUPS_JS})(scene);
  const chain = (n) => { const out = []; let p = n; for (let i = 0; p && i < 6; i++, p = p.parent) out.push(p.name); return out.join(' < '); };
  const r1 = (v) => Math.round(v * 10) / 10;
  return groups.map((g, gi) => ({ body: gi, skeletons: g.map((sk) => {
    const n0 = sk.bones[0] && sk.bones[0].getTransformNode();
    const ms = scene.meshes.filter((m) => m.skeleton === sk);
    return { name: sk.name, bones: sk.bones.length, node0: n0 ? n0.name + '#' + n0.uniqueId + ' ' + chain(n0.parent) : null,
      meshes: ms.map((m) => { const p = m.getAbsolutePosition(); return { name: m.name, on: m.isEnabled() && m.isVisible, verts: m.getTotalVertices ? m.getTotalVertices() : 0,
        mat: m.material ? m.material.name : null, at: [r1(p.x), r1(p.y), r1(p.z)], chain: chain(m.parent) }; }) };
  }) }));
})()`;

const b = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const mode of MODES) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  try {
    await p.goto(`${PAGE}?mode=${mode}&perf=off`, { waitUntil: 'domcontentloaded', timeout: 240000 });
    let phase = '';
    for (let i = 0; i < 240 && phase !== 'playing' && phase !== 'error'; i++) { await p.waitForTimeout(1000); phase = await p.evaluate(() => String((window as any).__phase ?? '')); }
    if (phase !== 'playing') { console.log(`${mode}: never played (${phase})`); continue; }
    await p.waitForTimeout(PLAY_MS);
    const c = await p.evaluate(CENSUS) as Array<{ body: number; skeletons: unknown[] }>;
    fs.writeFileSync(`${OUT}/census-${mode}.json`, JSON.stringify(c, null, 1));
    console.log(`${mode}: ${c.length} bodies, ${c.reduce((s, g) => s + g.skeletons.length, 0)} drawn skeletons → ${OUT}/census-${mode}.json`);
  } catch (e) { console.log(`${mode}: FAILED ${(e as Error).message.slice(0, 120)}`); }
  finally { await ctx.close(); }
}
await b.close();
