// lane/bat-elbow: THE BATTER IN THE REAL DERBY. Waits for a pitch, presses the swing when the ball is at a set place, and keeps for every frame a picture of him and where his
// fists, the bat and the ball are, so two runs (the switch off and on) can be laid side by side and compared to the millimetre.
//   ANY_MODE=1 WD_OFF=1 VIEW=640x720 SEED=7 TAG=him-off FEEL='{"anim.batElbowOn":0}' EXT=scripts/probes/motion-bar/bat-ext.mjs node scripts/probes/hoops-gap/drive.mjs derby ext <out>
//   env: BAT_AZ (degrees round him from the way his chest looks in the stance, 25) BAT_FRAMES (75) BAT_LEAD (frames of stance before the press, 24)
// Writes <out>/bat-<TAG>/NNN.jpg and frames.json.
import fs from 'node:fs';
import path from 'node:path';
export default async function ({ ev, runFrames, say, OUT }) {
  const dir = path.join(OUT, `bat-${process.env.TAG || 'run'}`), N = Number(process.env.BAT_FRAMES ?? 75), LEAD = Number(process.env.BAT_LEAD ?? 24); fs.mkdirSync(dir, { recursive: true });
  const file = await ev(([AZ]) => {
    const dev = window.__FEL_DEV__, scene = dev.scene, top = (n) => { while (n && n.parent) n = n.parent; return n; }, clean = (x) => String(x).replace(/^mixamorig:?/, '').replace(/(_c\d+)+$/, '').replace(/_p\d+$/, ''), root = top(dev.hero());
    const sk = scene.skeletons.find((s) => s.bones.some((b) => { const t = b.getTransformNode(); return t && t.isDescendantOf(root); })), by = new Map(sk.bones.map((b) => b.getTransformNode()).filter(Boolean).map((n) => [clean(n.name), n])), V3 = root.position.constructor, at = (b) => { const n = by.get(b); n.computeWorldMatrix(true); return n.getAbsolutePosition().clone(); };
    let draw = false; for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) { const o = WebGL2RenderingContext.prototype[k]; WebGL2RenderingContext.prototype[k] = function (...a) { if (draw) return o.apply(this, a); }; }
    const gid = CanvasRenderingContext2D.prototype.getImageData; CanvasRenderingContext2D.prototype.getImageData = function (x, y, w, h, ...r) { const d = gid.call(this, x, y, w, h, ...r); if (w === 64 && h === 64) d.data.fill(128); return d; };
    const B = window.__bat = { on: false, pics: [], rows: [] }; let probe = null, back = null, place = null, hid = []; const ball = scene.metadata.baseball;
    scene.onBeforeRenderObservable.add(() => {
      draw = B.on; if (!B.on) return;
      if (!place) { const r = at('RightArm').subtract(at('LeftArm')); r.y = 0; r.normalize(); let f = V3.Cross(r, V3.Up()); const toe = at('LeftToeBase').subtract(at('LeftFoot')); toe.y = 0; if (V3.Dot(f, toe) < 0) f = f.scale(-1); const h = at('Hips'), a = Math.atan2(f.x, f.z) + AZ * Math.PI / 180; place = { to: new V3(h.x, 1.12, h.z), eye: new V3(h.x + Math.sin(a) * 2.4, 1.5, h.z + Math.cos(a) * 2.4) }; }
      if (!probe) { probe = scene.activeCamera.clone('batCam'); probe.detachControl && probe.detachControl(); probe.parent = null; probe.lockedTarget = null; probe.fov = 0.8; probe.minZ = 0.1; }
      hid = scene.meshes.filter((m) => m.isVisible && /^(reticle|derby_cue)/.test(m.name)); for (const m of hid) m.isVisible = false;   // (the aiming rings stand in front of his arms)
      back = scene.activeCamera; if (probe.setPosition) { probe.setTarget(place.to); probe.setPosition(place.eye); } else { probe.position.copyFrom(place.eye); probe.setTarget(place.to); } scene.activeCamera = probe; probe.getViewMatrix(true);
    });
    const fist = (s) => { const w = at(`${s}Hand`), e = at(`${s}ForeArm`); return w.add(w.subtract(e).normalize().scale(0.07)).asArray(); };
    scene.onAfterRenderObservable.add(() => { if (B.on) { const m = scene.getMeshByName('derby_bat'), st = ball.state(); B.pics.push(scene.getEngine().getRenderingCanvas().toDataURL('image/jpeg', 0.9)); B.rows.push({ L: fist('Left'), R: fist('Right'), wl: at('LeftHand').asArray(), wr: at('RightHand').asArray(), el: at('LeftForeArm').asArray(), sl: at('LeftArm').asArray(), bat: m ? [...m.getAbsolutePosition().asArray(), ...m.rotationQuaternion.asArray()] : null, held: m?.metadata?.batGripHeld, ball: [st.ballZ, st.ballY], hit: st.home ?? null }); } if (back) { scene.activeCamera = back; back = null; for (const m of hid) m.isVisible = true; } draw = false; }, undefined, true);
    return scene.metadata.felHeroUrl ?? sk.name;
  }, [Number(process.env.BAT_AZ ?? 25)]);
  const st = () => ev(() => window.__FEL_DEV__.scene.metadata.baseball.state()); let s = await st(), k = 0;
  for (; k < 1500 && !(s.incoming && s.ballZ < Number(process.env.BAT_Z ?? 12)); k++) { await runFrames(1); s = await st(); } say(`${file}: pitch ${s.incoming} at z ${s.ballZ?.toFixed(2)} after ${k}`);
  const keep = async (from) => { const got = await ev(() => { const B = window.__bat, g = B.pics; B.pics = []; return g; }); got.forEach((p, i) => fs.writeFileSync(path.join(dir, String(from + i).padStart(3, '0') + '.jpg'), Buffer.from(p.split(',')[1], 'base64'))); return from + got.length; };
  await ev(() => { window.__bat.on = true; }); let n = 0, press = -1, seen = '';
  for (let f = 0; f < N; f++) { if (f === LEAD) { await ev(() => window.__bus.emit({ t: 'button', btn: 'A', pressed: true })); press = f; } if (f === LEAD + 4) await ev(() => window.__bus.emit({ t: 'button', btn: 'A', pressed: false })); await runFrames(1); n = await keep(n); }
  const rows = await ev(() => { window.__bat.on = false; return window.__bat.rows; }); await runFrames(120); s = await st(); seen = JSON.stringify(s); fs.writeFileSync(path.join(dir, 'frames.json'), JSON.stringify({ press, rows, after: s })); fs.writeFileSync(path.join(dir, 'ok'), String(n)); say(`${n} pictures; after ${seen.slice(0, 300)}`);
}
