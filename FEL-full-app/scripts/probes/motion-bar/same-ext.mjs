// lane/motion-3v3-3: IS THE CHEAP MATRIX THE DEAR ONE, IN A REAL GAME? Plays any mode with any-ext's presses on a page whose matrixUnder (lib/babylon/anim/oneMatrix.ts) also asks Babylon
// for the forced matrix, line and all, right after its own, and holds the 16 numbers of both together (same-build.mjs makes that page). The forced one stands, so
// the game goes on as it was before, and every call that agrees is a joint drawn the same.
//   node scripts/probes/motion-bar/same-build.mjs <site> && ANY_MODE=1 LOAD_NODRAW=1 NODRAW=1 FRAMES=900 TAG=k EXT=scripts/probes/motion-bar/same-ext.mjs PAGE=dev node scripts/probes/hoops-gap/drive.mjs karate|dunk ext <out>
// Writes <out>/same-<mode>.json: how many calls, how many differ, who asked; and the hero's joints (turns and places only) from frame SAME_FROM on, SAME_N frames.
import fs from 'node:fs';
import path from 'node:path';
import base from './any-ext.mjs';
export default async function (o) {
  const FROM = Number(process.env.SAME_FROM ?? 300), N = Number(process.env.SAME_N ?? 40), run = o.runFrames; let on = false;
  const arm = () => o.ev(([FROM, N]) => {
    const scene = window.__FEL_DEV__.scene, top = (n) => { while (n && n.parent) n = n.parent; return n; }, root = top(window.__FEL_DEV__.hero()), clean = (n) => String(n).replace(/^mixamorig:?/, '').replace(/(_c\d+)+$/, '').replace(/_p\d+$/, ''), r5 = (v) => Math.round(v * 1e5) / 1e5;
    const nodes = scene.skeletons.flatMap((s) => s.bones).map((b) => b.getTransformNode()).filter((t, i, a) => t && t.isDescendantOf(root) && a.indexOf(t) === i), R = window.__rows = { names: nodes.map((n) => clean(n.name)), root: [], hips: [], q: [], clip: [] }, hips = nodes.find((n) => clean(n.name) === 'Hips'); let F = 0;
    window.__same.n = 0; window.__same.by = {};
    scene.onAfterRenderObservable.add(() => { if (F++ < FROM || R.q.length >= N) return; const rq = root.rotationQuaternion ?? root.rotation.toQuaternion(); R.root.push([root.position.x, root.position.y, root.position.z, rq.x, rq.y, rq.z, rq.w].map(r5)); R.hips.push([hips.position.x, hips.position.y, hips.position.z].map(r5));
      R.q.push(nodes.flatMap((n) => { const q = n.rotationQuaternion ?? n.rotation.toQuaternion(); return [q.x, q.y, q.z, q.w].map(r5); })); let w = 0, c = ''; for (const g of scene.animationGroups) if (g.isPlaying && g.targetedAnimations[0]?.target.isDescendantOf?.(root) && (g.weight < 0 ? 1 : g.weight) > w) { w = g.weight < 0 ? 1 : g.weight; c = g.name; } R.clip.push(c); }, undefined, true);
  }, [FROM, N]);
  await base({ ...o, runFrames: async (n) => { await run(n); if (!on) { on = true; await arm(); } } });
  const d = await o.ev(() => ({ same: window.__same, rows: window.__rows, mode: window.__FEL_DEV__.scene.metadata.felModeId })); fs.writeFileSync(path.join(o.OUT, `same-${o.MODE}.json`), JSON.stringify(d));
  o.say(`${d.mode}: ${d.same.n} matrices asked for, ${d.same.off} not the same number for number, worst ${d.same.worst}`); o.result.same = d.same;
}
