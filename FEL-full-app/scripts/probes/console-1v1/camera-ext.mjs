// console-1v1 / camera-ext — the 1v1 camera in NATURAL play on a phone (lane/console-1v1, 2026-12-03). An `ext` scenario for
// scripts/probes/hoops-gap/drive.mjs: it adds a per-frame camera + framing recorder, then plays hoops-play/flow-ext.mjs's natural game
// (the rig's intent bot on both ends, the deterministic clock, no seams forcing possessions) unchanged. Each frame:
//   frame, eye x y z, forward x y z, fov, replay on, hero head NDC x y, hero lower-foot NDC y, hero hips NDC x y, rival hips NDC x y,
//   rival head NDC y, rim NDC x y (NDC: −1..1, +y up; on screen when both |x|, |y| ≤ 1).
// ./camera-analyze.mjs reads it. Run upright (VIEW=195x422, the 390x844 phone's shape) and sideways (VIEW=422x195).
//   gate-run.sh 890 scripts/probes/hoops-gap/run-set.sh <site> <out> "onevone ext EXT=$PWD/scripts/probes/console-1v1/camera-ext.mjs TAG=c7 SEED=7 VIEW=195x422 NODRAW=1 WD_OFF=1 FLOW_FRAMES=3600"
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
export default async function camera(args) {
  const { ev, say, result } = args;
  say('cam: ' + await ev(() => {
    const dev = window.__FEL_DEV__, scene = dev.scene; const top = (n) => { while (n && n.parent) n = n.parent; return n; };
    const clean = (n) => String(n).replace(/^mixamorig:?/, '').replace(/(_c\d+)+$/, '').replace(/_p\d+$/, '');
    const bonesOf = (root) => { const sk = scene.skeletons.find((s) => s.bones.some((b) => { const t = b.getTransformNode(); return t && t.isDescendantOf(root); })); const m = new Map(); if (sk) for (const b of sk.bones) { const t = b.getTransformNode(); if (t) m.set(clean(t.name), t); } return m; };
    const hero = top(dev.hero()); const hb = bonesOf(hero);
    const foeRoot = scene.metadata.onevone && scene.metadata.onevone.foeRoot; const fb = foeRoot ? bonesOf(foeRoot) : new Map();
    const rimMesh = scene.meshes.find((m) => m.name === 'juice_rim') || scene.meshes.find((m) => /(^|_)rim($|_)/i.test(m.name));   // HoopJuice's ring sits at the play rim
    const V3 = scene.activeCamera.position.constructor;
    const rows = window.__camRows = [];
    const ndc = (n) => { if (!n) return [NaN, NaN]; const p = n.getAbsolutePosition ? n.getAbsolutePosition() : n; const q = V3.TransformCoordinates(p, scene.getTransformMatrix()); return [q.x, q.y]; };
    scene.onAfterRenderObservable.add(() => {
      if (rows.length > 40000) return;
      try {
        const cam = scene.activeCamera; const cp = cam.globalPosition || cam.position; const fw = cam.getDirection(new V3(0, 0, 1));
        const head = ndc(hb.get('Head')), lf = ndc(hb.get('LeftFoot')), rf = ndc(hb.get('RightFoot')), hip = ndc(hb.get('Hips') || hero);
        const fh = ndc(fb.get('Hips') || foeRoot), fhead = ndc(fb.get('Head')), rim = ndc(rimMesh);
        const r4 = (v) => Math.round(v * 1e4) / 1e4;
        rows.push([window.__hg.frame, cp.x, cp.y, cp.z, fw.x, fw.y, fw.z, cam.fov || 0, scene.metadata && scene.metadata.felCinematic ? 1 : 0, head[0], head[1], Math.min(lf[1], rf[1]), hip[0], hip[1], fh[0], fh[1], fhead[1], rim[0], rim[1]].map((v, i) => (i === 0 || i === 8 ? v : r4(v))));
      } catch (e) { /* the recorder never breaks the game */ }
    });
    return `ok hero bones ${hb.size}, foe bones ${fb.size}, rim mesh ${rimMesh ? rimMesh.name : 'NONE'}`;
  }));
  const flow = await import(path.join(HERE, '../hoops-play/flow-ext.mjs'));
  await flow.default(args);
  result.camRows = await ev(() => window.__camRows);
  await args.checkpoint('camera');
}
