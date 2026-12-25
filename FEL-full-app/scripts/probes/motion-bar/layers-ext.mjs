// lane/motion-dunks: WHICH LAYER MOVED THE LEG, and what the clear-view fade did. ../hoops-anim/anim-ext.mjs as it is, with every observer that
// runs after the clips wrapped: the six leg bones of the player are read after the clips and after each layer that changed them. Use it when a
// pop is there before the polish pass (qb in the dump) and no clip change explains it:
//   EXT=scripts/probes/motion-bar/layers-ext.mjs AE_DUMP=1 TAG=x node scripts/probes/hoops-gap/drive.mjs onevone ext <out>
// Writes <out>-layers-<TAG>.json: { labels, rows: [frame, label, 24 numbers], fades: [frame, mesh, 1 in | 0 out] } (label 0 = the clips alone).
import fs from 'node:fs';
import base from '../hoops-anim/anim-ext.mjs';
export default async function (o) {
  let armed = false; const run = o.runFrames;
  const arm = () => o.ev(() => {
    const dev = window.__FEL_DEV__, scene = dev.scene, top = (n) => { while (n && n.parent) n = n.parent; return n; }, root = top(dev.hero()), clean = (n) => String(n).replace(/^mixamorig:?/, '').replace(/(_c\d+)+$/, '').replace(/_p\d+$/, '');
    const sk = scene.skeletons.find((s) => s.bones.some((b) => { const t = b.getTransformNode(); return t && t.isDescendantOf(root); })), of = (n) => sk.bones.map((b) => b.getTransformNode()).find((t) => t && clean(t.name) === n), legs = ['LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'].map(of);
    const L = window.__layers = { labels: ['clips'], rows: [], fades: [] }, ids = new Map(), read = () => legs.flatMap((t) => { const q = t.rotationQuaternion; return q ? [q.x, q.y, q.z, q.w].map((v) => Math.round(v * 1e4) / 1e4) : [0, 0, 0, 1]; });
    let last = read(); const put = (id, force) => { const ae = window.__ae; const q = read(); if (ae && ae.rec && (force || q.some((v, i) => Math.abs(v - last[i]) > 2e-4))) L.rows.push([ae.F, id, ...q]); last = q; };
    const wrap = (obs, name, first) => { const go = obs.notifyObservers; obs.notifyObservers = function (...a) { if (first) put(0, true); for (const ob of [...this._observers]) if (!ob.__w) { const f = ob.callback, id = L.labels.push(`${name}: ${String(f).replace(/\s+/g, ' ').slice(0, 160)}`) - 1; ob.__w = true; ob.callback = function (...b) { const r = f.apply(this, b); put(id); return r; }; } return go.apply(this, a); }; };
    wrap(scene.onAfterAnimationsObservable, 'afterAnimations', true); wrap(scene.onBeforeRenderObservable, 'beforeRender'); wrap(scene.onBeforeActiveMeshesEvaluationObservable, 'beforeMeshes');
    const seen = new Map(); scene.onAfterRenderObservable.add(() => { const F = (window.__ae || {}).F; for (const m of scene.meshes) { const v = m.visibility, was = seen.get(m); if (was === undefined) { seen.set(m, [v, false]); continue; } const low = v < was[0] - 0.02 || (m.isVisible === false && was[2] !== false && !!m.sourceMesh); if (low !== was[1]) { L.fades.push([F, m.name, low ? 1 : 0]); was[1] = low; } if (!was[1]) { was[0] = Math.max(was[0], v); was[2] = m.isVisible; } } });
  });
  await base({ ...o, runFrames: async (...a) => { if (!armed) { armed = true; await arm(); } return run(...a); } });
  fs.writeFileSync(`${o.OUT}-layers-${process.env.TAG || 'run'}.json`, await o.ev(() => JSON.stringify(window.__layers)));
}
