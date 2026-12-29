// lane/motion-3v3-2: ONE GAME, KEPT WHOLE. Two runs of one seed drift apart (the same code, the same seed: another play from frame 174 or 921 on), so a change to a
// drawing layer cannot be counted by playing twice. This keeps what the layers were GIVEN in one real game; play-again.mts then runs the layers themselves
// over it, with any switch, and every run is the same play to the last frame.
//   build the page with play-entry.mjs, then: EXT=scripts/probes/motion-bar/play-ext.mjs NODRAW=1 WD_OFF=1 AE_FORCE=def,off SEED=8 FRAMES=3600 TAG=s8 node scripts/probes/hoops-gap/drive.mjs threevthree|onevone ext <out>
// Writes <out>/play-<TAG>.json.gz. Per frame and body: the root, the hips and the legs as the foot glide found them, and the legs as it left them; the hips and every bone as the polish pass
// found them; every bone as drawn; the ball and the hand it hangs from; the clip.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import base from '../hoops-anim/anim-ext.mjs';
export default async function (o) {
  const FRAMES = Number(process.env.FRAMES ?? 3600), MODE = process.argv[2]; let armed = false; const run = o.runFrames;
  const arm = () => o.ev(([MODE, MAXF]) => {
    const dev = window.__FEL_DEV__, scene = dev.scene, S = scene.metadata[MODE], pol = scene.metadata.animPolish, AE = window.__ae, G = window.__play.FootGlide;
    const top = (x) => { while (x && x.parent) x = x.parent; return x; }, clean = (x) => String(x).replace(/^mixamorig:?/, '').replace(/(_c\d+)+$/, '').replace(/_p\d+$/, '');
    const roots = { me: top(dev.hero()) }; if (MODE === 'onevone' && S.foeRoot) roots.foe = top(S.foeRoot); if (S.jobs) for (const j of S.jobs()) if (j.root && !roots[j.id]) roots[j.id] = top(j.root);
    const ids = Object.keys(roots), LEGS = ['LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'], V3 = (v) => [v.x, v.y, v.z], Q = (n) => { const q = n.rotationQuaternion ?? scene.activeCamera.absoluteRotation.constructor.FromEulerAngles(n.rotation.x, n.rotation.y, n.rotation.z); return [q.x, q.y, q.z, q.w]; };
    const B = ids.map((id) => {
      const root = roots[id], sk = scene.skeletons.find((s) => s.bones.some((b) => { const t = b.getTransformNode(); return t && t.isDescendantOf(root); })), nodes = sk.bones.map((b) => b.getTransformNode()).filter(Boolean), by = new Map(nodes.map((n) => [clean(n.name), n])), hips = by.get('Hips');
      const chain = []; for (let p = hips.parent; p; p = p.parent) chain.unshift(p);
      return { id, root, sk, nodes, hips, legs: LEGS.map((n) => by.get(n)), names: nodes.map((n) => clean(n.name)), still: { chain: chain.map((n) => ({ name: clean(n.name), p: V3(n.position), q: Q(n), s: V3(n.scaling) })), bones: nodes.map((n) => ({ name: clean(n.name), p: V3(n.position), q: Q(n), s: V3(n.scaling) })) } };
    });
    const NQ = Math.max(...B.map((b) => b.nodes.length)), W = 7 + 7 + 24 + 7 + NQ * 4 + NQ * 4 + 4 + 24, D = new Float32Array(MAXF * B.length * W), clip = new Int16Array(MAXF * B.length).fill(-1), names = [], dt = new Float32Array(MAXF);
    const A = window.__rec = { D, clip, names, dt, W, NQ, ids, still: B.map((b) => ({ id: b.id, ...b.still, names: b.names })), n: 0 }, at = (bi) => (AE.F * B.length + bi) * W, on = () => AE.rec && AE.F < MAXF, ball = () => scene.getMeshByName('ball');
    B.forEach((b, bi) => {
      const g = G.for(scene, b.sk, b.root), go = g.apply; g.apply = function () { if (on()) { const o = at(bi), v = [...V3(b.root.position), ...Q(b.root), ...V3(b.hips.position), ...Q(b.hips), ...b.legs.flatMap(Q)]; D.set(v, o); } const r = go.call(this); if (on()) D.set(b.legs.flatMap(Q), at(bi) + 49 + NQ * 8); return r; };
      const h = pol[b.id], was = h.before; h.before = () => { was?.(); if (!on()) return; const o = at(bi) + 38; D.set([...V3(b.hips.position), ...Q(b.hips), ...b.nodes.flatMap(Q)], o); dt[AE.F] = scene.getEngine().getDeltaTime() / 1000 * (scene.animationTimeScale ?? 1);
        const m = ball(); let hand = 0; for (let p = m?.parent, i = 0; p && i < 10; p = p.parent, i++) { const k = b.nodes.indexOf(p); if (k >= 0) { hand = k + 1; break; } } if (m) D.set([...V3(m.getAbsolutePosition()), hand], at(bi) + 45 + NQ * 8); };
    });
    const id = (s) => { let i = names.indexOf(s); if (i < 0) i = names.push(s) - 1; return i; }, own = new WeakMap(), who = (g) => { let k = own.get(g); if (k === undefined) { const t = g.targetedAnimations[0]?.target; k = B.findIndex((b) => b.nodes.includes(t) || b.root === t); own.set(g, k); } return k; };
    scene.onAfterRenderObservable.add(() => {   // as drawn: before the polish puts the pose back, and before the base recorder counts the frame
      if (!on()) return; const best = B.map(() => 0); B.forEach((b, bi) => D.set(b.nodes.flatMap(Q), at(bi) + 45 + NQ * 4));
      for (const g of scene.animationGroups) { if (!g.isPlaying) continue; const k = who(g); if (k < 0) continue; const w = g.weight < 0 ? 1 : g.weight; if (w > best[k]) { best[k] = w; clip[AE.F * B.length + k] = id(g.name.replace(/_c\d+$/, '')); } }
      A.n = AE.F + 1;
    }, undefined, true);
  }, [MODE, FRAMES + 60]);
  await base({ ...o, runFrames: async (...a) => { if (!armed) { armed = true; await arm(); } return run(...a); } });
  const part = (k) => o.ev((k) => { const A = window.__rec, n = A.n * A.ids.length, a = k === 'D' ? A.D.subarray(0, n * A.W) : k === 'dt' ? A.dt.subarray(0, A.n) : A.clip.subarray(0, n), u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }, k);
  const head = await o.ev(() => { const A = window.__rec; return { n: A.n, W: A.W, NQ: A.NQ, ids: A.ids, still: A.still, names: A.names }; });
  fs.writeFileSync(path.join(o.OUT, `play-${process.env.TAG || 'run'}.json.gz`), zlib.gzipSync(JSON.stringify({ mode: MODE, ...head, D: await part('D'), dt: await part('dt'), clip: await part('clip') }))); o.say(`play kept: ${head.n} frames, ${head.ids}`);
}
