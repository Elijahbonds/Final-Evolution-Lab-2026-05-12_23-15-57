// cloth-bar: THE CLOTHES IN EVERY MOVE. In a mode's real page the player is put through every clip that mode loads, at several moments of each, and asked whether skin comes through the cloth (through.js, the
// clothes check's own rule). One photograph of a stance says nothing about the swing after it.
//   PAGE=… MODES=derby,golf TIER=mobile|desktop BODY=male QUERY='' FEEL='{}' AT=.05,.2,.35,.5,.65,.8,.95 OUT=<file.json> npx tsx scripts/probes/cloth-bar/wear.mts
// DUMP=<file> keeps each pose too, bone by bone, for the tailor (game_poses.py).
// → a line a mode with its worst moments, and the JSON. A moment is TORN as sheet.py has it: more than 2 % of the skin beside cloth, and 8 points or more.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { chromiumExe } from '../_chromium.mts';
const { PAGE = 'http://127.0.0.1:4007/zone.html', MODES = 'derby', TIER = 'mobile', BODY = 'male', QUERY = '', FEEL = '{}', AT = '.05,.2,.35,.5,.65,.8,.95', OUT = '', DUMP = '', SHARE = '0.02', POINTS = '8' } = process.env;
type Row = { clip: string; at: number; share: number; through: number; near: number; worstMm: number; where: Record<string, number> };
const b = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), all: Record<string, unknown> = {}, dump: Record<string, unknown> = {};
for (const mode of MODES.split(',')) {
  const p = await (await b.newContext({ viewport: TIER === 'mobile' ? { width: 195, height: 422 } : { width: 320, height: 200 }, deviceScaleFactor: 1, isMobile: TIER === 'mobile', hasTouch: TIER === 'mobile' })).newPage(); await p.addInitScript({ content: 'window.__name = (f) => f;' }); p.setDefaultTimeout(110000);
  try {
    await p.goto(`${PAGE}?mode=${mode}&perf=off&tier=${TIER}&body=${BODY}${QUERY}&feel=${encodeURIComponent(FEEL)}`, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => (window as unknown as { __phase?: string }).__phase === 'playing', null, { polling: 300 });
    // the skin's mask is fitted a moment after the body stands there: without it all the skin under the clothes counts
    await p.waitForFunction(() => { const r = (window as any).__LODAB.recs.find((q: any) => q.body.__fel.role === 'player'), m = r?.body.root.getChildMeshes(false).find((q: any) => /^Body(_|$)/.test(q.name)); return !m || !!m.metadata?.felBodyMask; }, null, { polling: 300, timeout: 40000 }); await p.waitForTimeout(1200);
    await p.evaluate(fs.readFileSync(new URL('./through.js', import.meta.url), 'utf8'));
    const got = await p.evaluate(`(() => {
      const r = window.__LODAB.recs.find((q) => q.body.__fel.role === 'player' && !q.body.root.isDisposed()), B = r.body, nodes = {}, live = new Map(), out = [], none = [], poses = {}, hold = (k) => { poses[k] = Object.fromEntries([...Object.entries(nodes)].filter(([, n]) => n.rotationQuaternion).map(([b, n]) => [b, n.rotationQuaternion.asArray().map((x) => Math.round(x * 1e4) / 1e4)])); };
      for (const k of B.skeleton.bones) { const t = k.getTransformNode(); if (!t) continue; nodes[k.name.replace(/^.*:/, '')] = t; live.set(t, [t.position.clone(), t.rotationQuaternion && t.rotationQuaternion.clone()]); }
      const meshes = B.root.getChildMeshes(false).filter((m) => m.skeleton && m.isEnabled() && m.isVisible && m.getTotalVertices() > 0), who = { nodes, meshes, root: B.root }, rest = () => { for (const [t, [q, w]] of live) { t.position.copyFrom(q); if (w) t.rotationQuaternion.copyFrom(w); } };
      const wears = meshes.map((m) => m.name.replace(/_c\\d+$/, '')).filter((n) => /^Kit_(tops|shorts)/.test(n) ).join(' '), sewn = meshes.filter((m) => m.metadata && m.metadata.felTailored).length;
      hold('LIVE@0'); { const q = window.__through(who); out.push({ clip: 'LIVE', at: 0, share: q.share, through: q.through, near: q.near, worstMm: q.worstMm, where: q.where }); }      // as the game had them, with all it adds to the clip
      for (const clip of B.animator.clipNames) { B.animator.play(clip, { loop: true }); const g = B.animator.currentGroup; if (!g || !g.targetedAnimations.length) { none.push(clip); continue; }
        for (const f of [${AT}]) { rest(); const at = g.from + (g.to - g.from) * f; for (const a of g.targetedAnimations) { const v = a.animation.evaluate(at), k = a.animation.targetProperty; if (k === 'rotationQuaternion' && a.target.rotationQuaternion) a.target.rotationQuaternion.copyFrom(v); else if (k === 'position' && a.target.position) a.target.position.copyFrom(v); }
          hold(clip + '@' + f); const q = window.__through(who); if (q.near) out.push({ clip, at: f, share: q.share, through: q.through, near: q.near, worstMm: q.worstMm, where: q.where }); } }
      return { wears, sewn, none, out, poses }; })()`) as { wears: string; sewn: number; none: string[]; out: Row[]; poses: Record<string, unknown> };
    const torn = got.out.filter((q) => q.share > Number(SHARE) && q.through >= Number(POINTS)).sort((x, y) => y.share - x.share); dump[mode] = got.poses; all[mode] = { wears: got.wears, none: got.none, out: got.out, torn: torn.length };
    const name = (q: Row): string => `${q.clip}@${q.at} ${(q.share * 100).toFixed(1)}% ${q.worstMm}mm ${Object.entries(q.where).sort((x, y) => y[1] - x[1]).slice(0, 2).map(([k, n]) => `${k}:${n}`).join(' ')}`;
    console.log(`${torn.length ? 'TORN ' : 'clean'} ${mode} ${TIER} ${BODY} | ${got.wears} (${got.sewn} sewn) | ${torn.length} of ${got.out.length} moments, ${new Set(torn.map((q) => q.clip)).size} of ${new Set(got.out.map((q) => q.clip)).size} clips | ${(torn.length ? torn : [...got.out].sort((x, y) => y.share - x.share)).slice(0, 5).map(name).join('; ')} | ${name(got.out[0])}`);
  } catch (e) { console.log(`FAILED ${mode} ${TIER} ${BODY} ${(e as Error).message.slice(0, 160)}`); }
  await p.context().close();
}
if (DUMP) fs.writeFileSync(DUMP, JSON.stringify(dump)); if (OUT) fs.writeFileSync(OUT, JSON.stringify(all)); await b.close(); process.exit(0);
