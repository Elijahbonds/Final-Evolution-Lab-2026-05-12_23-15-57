// lane/motion-bar: THE DUNK, FILMED. One drive to the rim and one press in 1v1 on the deterministic rig (../hoops-gap/drive.mjs `ext`),
// the same inputs on the same frames every run, so a run with a knob off and one with it on line up frame for frame.
//   EXT=scripts/probes/motion-bar/dunk-ext.mjs FEEL='{"anim.captureMovesOn":2}' TAG=new node scripts/probes/hoops-gap/drive.mjs onevone ext <out>
//   env: MB_FROM (metres from the rim at the press, default 2.75: the game's dunk range is 2.8), MB_N / MB_EVERY (strip frames, default 48 every 2), MB_CAM=side|game (default side: a
//   plain camera beside the hero, no post effects; game: the player's own view), MB_STAND=1 (the standing dunk under the rim),
//   MB_FOE=away (the defender is kept up the floor, so the dunk is the open one)
//   MB_PACE (how far the stick is pushed, default 1 with the sprint held; .7 is a jog, and the game answers a jog with the one-hand power slam).
// Writes <out>/dunk-<TAG>/NN.jpg, joints.json (the hero as drawn: every joint's place and turn a frame, for clip-checks.mts) and the log.
import fs from 'node:fs';
import path from 'node:path';
export default async function ({ ev, runFrames, say, result, OUT }) {
  const FROM = Number(process.env.MB_FROM ?? 2.75), N = Number(process.env.MB_N ?? 48), EVERY = Number(process.env.MB_EVERY ?? 2), CAM = process.env.MB_CAM ?? 'side', TAG = process.env.TAG || 'run', AWAY = process.env.MB_FOE === 'away', PACE = Number(process.env.MB_PACE ?? 1);
  await ev(([cam]) => {
    const dev = window.__FEL_DEV__, scene = dev.scene; let root = dev.hero(); while (root.parent) root = root.parent;
    const sk = scene.skeletons.find((s) => s.bones.some((b) => { const t = b.getTransformNode(); return t && t.isDescendantOf(root); })); const nodes = sk.bones.map((b) => b.getTransformNode()).filter(Boolean);
    const M = window.__mb = { on: false, want: false, c: 0, every: 2, n: 48, out: [], names: nodes.map((n) => n.name.replace(/^mixamorig:?/, '').replace(/(_c\d+)+$/, '')), P: [], Q: [], root: [], f: [], ball: [] };
    const hips = nodes[M.names.indexOf('Hips')], V3 = scene.activeCamera.position.constructor, GameCam = scene.activeCamera;
    // Only the strip's frames are drawn (the game, the clips and the layers run as drawn on every frame).
    let draw = true; for (const C of [window.WebGL2RenderingContext]) for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) { const o = C.prototype[k]; if (o) C.prototype[k] = function (...a) { if (draw) return o.apply(this, a); }; }
    const gid = CanvasRenderingContext2D.prototype.getImageData; CanvasRenderingContext2D.prototype.getImageData = function (x, y, w, h, ...r) { const d = gid.call(this, x, y, w, h, ...r); if (w === 64 && h === 64) d.data.fill(128); return d; };
    let probe = null, was = null; draw = false;
    scene.onBeforeRenderObservable.add(() => {
      const take = M.want && M.out.length < M.n && (M.c++ % M.every) === 0; M.take = take; draw = take; if (!take || cam !== 'side') return;
      if (!probe) { probe = GameCam.clone('mbCam'); probe.detachControl?.(); probe.parent = null; probe.lockedTarget = null; probe.inputs?.clear?.(); probe.fov = 0.62; const p = hips.getAbsolutePosition(), rim = new V3(0, 0, -0.6); const d = rim.subtract(p); d.y = 0; d.normalize(); const mid = p.add(d.scale(1.6)); M.eye = new V3(mid.x - d.z * 5.6, 1.9, mid.z + d.x * 5.6); M.at = new V3(mid.x, 1.75, mid.z); }
      was = scene.activeCamera; if (probe.setPosition) { probe.setTarget(M.at.clone()); probe.setPosition(M.eye.clone()); } else { probe.position.copyFrom(M.eye); probe.setTarget(M.at); } probe.minZ = 0.1; scene.activeCamera = probe; probe.getViewMatrix(true);
    });
    const r5 = (x) => Math.round(x * 1e5) / 1e5;
    scene.onAfterRenderObservable.add(() => {
      if (M.on) { M.f.push(window.__frameNo || 0); M.P.push(nodes.map((n) => { const p = n.getAbsolutePosition(); return [r5(p.x), r5(p.y), r5(p.z)]; })); M.Q.push(nodes.map((n) => { const q = n.rotationQuaternion; return q ? [r5(q.x), r5(q.y), r5(q.z), r5(q.w)] : [0, 0, 0, 1]; })); const r = root.getAbsolutePosition(); M.root.push([r5(r.x), r5(r.y), r5(r.z)]); const b = scene.getMeshByName('ball').getAbsolutePosition(); M.ball.push([r5(b.x), r5(b.y), r5(b.z)]); }
      if (M.take) M.out.push([window.__frameNo || 0, scene.getEngine().getRenderingCanvas().toDataURL('image/jpeg', 0.88)]);
      if (was) { scene.activeCamera = was; was = null; }
    }, undefined, true);
  }, [CAM]);
  const S = (fn) => ev((f) => window.__FEL_DEV__.scene.metadata.onevone[f](), fn);
  const steer = (m) => ev((mag) => { let r = window.__FEL_DEV__.hero(); while (r.parent) r = r.parent; const p = r.getAbsolutePosition(), tx = -p.x, tz = -0.6 - p.z, l = Math.hypot(tx, tz) || 1; window.__hg.steer(tx / l, tz / l, mag); return l; }, m);
  await S('offense'); await runFrames(60); if (PACE >= 1) await ev(() => window.__hg.turbo(true));
  let d = 99; for (let k = 0; k < 200 && d > FROM; k++) { d = await steer(PACE); if (AWAY) await ev(() => { const f = window.__FEL_DEV__.scene.metadata.onevone.foeRoot; f.position.x = 5; f.position.z = 9; }); if (PACE < 1 && d < FROM + Number(process.env.MB_LATE ?? 0.35)) await ev(() => window.__hg.turbo(true)); await runFrames(2); }
  if (process.env.MB_STAND === '1') { await ev(() => window.__hg.stick(0, 0)); await runFrames(30); }
  await ev(([n, e]) => { Object.assign(window.__mb, { on: true, want: true, n, every: e }); }, [N, EVERY]); await runFrames(8);
  const f0 = await ev(() => { window.__hg.press('X'); return window.__frameNo; }); await runFrames(10); await ev(() => { window.__hg.release('X'); }); await runFrames(24); await ev(() => { window.__hg.stick(0, 0); window.__hg.turbo(false); }); await runFrames(N * EVERY - 30);
  const got = await ev(() => { const M = window.__mb; M.on = false; M.want = false; return { out: M.out, names: M.names, p: M.P, q: M.Q, root: M.root, ball: M.ball, f: M.f }; });
  const dir = path.join(OUT, 'dunk-' + TAG); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  got.out.forEach(([, u], i) => fs.writeFileSync(path.join(dir, String(i).padStart(2, '0') + '.jpg'), Buffer.from(u.split(',')[1], 'base64')));
  const log = (await ev(() => window.__LOG)).filter((l) => l.f >= f0 - 5).map((l) => [l.f - f0, String(l.m).slice(0, 170)]);
  fs.writeFileSync(path.join(dir, 'joints.json'), JSON.stringify({ press: f0, from: d, fps: 60, frames: got.f, strip: got.out.map((x) => x[0]), names: got.names, p: got.p, q: got.q, root: got.root, ball: got.ball, log }));
  say(`dunk ${TAG}: pressed ${d.toFixed(2)} m out at frame ${f0}; ${got.out.length} pictures; ` + log.filter((l) => /DUNK|MOVE\]|CONTACT|layup/i.test(l[1])).slice(0, 5).map((l) => l.join(' ')).join(' | '));
  result.dunk = { press: f0, from: d };
}
