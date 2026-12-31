// lane/motion-3v3-2: WHO MOVED THIS LIMB. layers-ext.mjs for any body and all twenty bones, only in the frames named: the pose after the clips and after every
// observer that changed it, and where the leg's joints were. Find the frames in a dump of the same seed first (AE_DUMP=1; motion-bar/pops.py).
//   WHO_AT=me:1077,foe1:1075 [WHO_BEFORE=6] [WHO_AFTER=4] EXT=scripts/probes/motion-bar/who-ext.mjs NODRAW=1 WD_OFF=1 SEED=9 FRAMES=1100 TAG=x node scripts/probes/hoops-gap/drive.mjs threevthree ext <out>
// Writes <out>/who-<TAG>.json: { bones, labels, rows: [frame, body, label, 80 numbers (x y z w a bone), 12 (hip, ankle L; hip, ankle R), 3 (the body's front)] } (label 0 = the clips alone).
import fs from 'node:fs';
import path from 'node:path';
import base from '../hoops-anim/anim-ext.mjs';
const BONES = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'RightShoulder', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot'];
export default async function (o) {
  const AT = (process.env.WHO_AT ?? '').split(',').filter(Boolean).map((s) => s.split(':')).map(([b, f]) => [b, Number(f)]), n = (k, d) => Number(process.env[k] ?? d);
  let armed = false; const run = o.runFrames;
  const arm = () => o.ev(([AT, B4, AF, BONES, MODE]) => {
    const dev = window.__FEL_DEV__, scene = dev.scene, top = (x) => { while (x && x.parent) x = x.parent; return x; }, clean = (x) => String(x).replace(/^mixamorig:?/, '').replace(/(_c\d+)+$/, '').replace(/_p\d+$/, ''), S = scene.metadata[MODE];
    const roots = { me: top(dev.hero()) }; if (MODE === 'onevone' && S && S.foeRoot) roots.foe = top(S.foeRoot); if (S && S.jobs) for (const j of S.jobs()) if (j.root && !roots[j.id]) roots[j.id] = top(j.root);
    const body = {}; for (const id of new Set(AT.map((a) => a[0]))) { const sk = scene.skeletons.find((s) => s.bones.some((b) => { const t = b.getTransformNode(); return t && t.isDescendantOf(roots[id]); })); const nodes = sk.bones.map((b) => b.getTransformNode()).filter(Boolean); body[id] = { N: BONES.map((b) => nodes.find((t) => clean(t.name) === b)), root: roots[id], last: null }; }
    const L = window.__who = { bones: BONES, labels: ['clips'], rows: [] }, r4 = (v) => Math.round(v * 1e5) / 1e5;
    const read = (b) => b.N.flatMap((t) => { const q = t.rotationQuaternion; return q ? [q.x, q.y, q.z, q.w].map(r4) : [0, 0, 0, 1]; });
    const where = (b) => { for (const i of [0, 14, 16, 18, 15, 17, 19]) b.N[i].computeWorldMatrix(true); const p = [14, 18, 15, 19].flatMap((i) => { const v = b.N[i].getAbsolutePosition(); return [r4(v.x), r4(v.y), r4(v.z)]; }), f = b.root.forward; return [...p, r4(f.x), r4(f.y), r4(f.z)]; };
    const put = (id, first) => { const ae = window.__ae; if (!ae || !ae.rec) return; for (const k in body) { if (!AT.some(([b, f]) => b === k && ae.F >= f - B4 && ae.F <= f + AF)) continue; const b = body[k], q = read(b); if (first || !b.last || q.some((v, i) => Math.abs(v - b.last[i]) > 2e-4)) L.rows.push([ae.F, k, id, ...q, ...where(b)]); b.last = q; } };
    const wrap = (obs, name, first) => { const go = obs.notifyObservers; obs.notifyObservers = function (...a) { put(first ? 0 : L[name] ??= L.labels.push(`before ${name}`) - 1, first); for (const ob of [...this._observers]) if (!ob.__w) { const f = ob.callback, id = L.labels.push(`${name}: ${String(f).replace(/\s+/g, ' ').slice(0, 220)}`) - 1; ob.__w = true; ob.callback = function (...b) { const r = f.apply(this, b); put(id); return r; }; } return go.apply(this, a); }; };
    wrap(scene.onAfterAnimationsObservable, 'afterAnimations', true); wrap(scene.onBeforeRenderObservable, 'beforeRender'); wrap(scene.onBeforeActiveMeshesEvaluationObservable, 'beforeMeshes'); wrap(scene.onBeforeCameraRenderObservable, 'beforeCamera'); wrap(scene.onAfterRenderObservable, 'afterRender');
  }, [AT, n('WHO_BEFORE', 6), n('WHO_AFTER', 4), BONES, o.MODE ?? process.argv[2]]);
  await base({ ...o, runFrames: async (...a) => { if (!armed) { armed = true; await arm(); } return run(...a); } });
  fs.writeFileSync(path.join(o.OUT, `who-${process.env.TAG || 'run'}.json`), await o.ev(() => JSON.stringify(window.__who)));
}
