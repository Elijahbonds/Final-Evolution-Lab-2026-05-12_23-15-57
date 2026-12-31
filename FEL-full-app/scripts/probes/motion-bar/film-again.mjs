// lane/motion-3v3-2: A KEPT PLAY, DRAWN ON THE REAL COURT. Takes stretches written by play-again.mts (CUT=...) or clip-shoulder.ts (cut=...), puts the player's body through
// them joint by joint and photographs every frame: with the switch off and on it is the same play, the same camera and the same frame, so the repair is all that differs.
//   CUTS='[{"name":"stumble","files":{"off":"a.json","on":"b.json"},"az":90,"far":3}]' EXT=scripts/probes/motion-bar/film-again.mjs WD_OFF=1 LOAD_NODRAW=0 VIEW=640x720 TAG=x node scripts/probes/hoops-gap/drive.mjs onevone ext <out>
//   az: where the camera stands round him, degrees from the way he faces half way through  far: metres  up: its height
// Writes <out>/<name>-<off|on>/NNN.jpg. Resumes (a folder with an ok file is left alone).
import fs from 'node:fs';
import path from 'node:path';
export default async function ({ ev, runFrames, say, OUT }) {
  await ev(() => {
    let draw = false; for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements', 'clear', 'blitFramebuffer']) if (C.prototype[k]) { const f = C.prototype[k]; C.prototype[k] = function (...a) { if (draw) return f.apply(this, a); }; }
    const gid = CanvasRenderingContext2D.prototype.getImageData; CanvasRenderingContext2D.prototype.getImageData = function (x, y, w, h, ...r) { const d = gid.call(this, x, y, w, h, ...r); if (w === 64 && h === 64) d.data.fill(128); return d; };
    const dev = window.__FEL_DEV__, scene = dev.scene, top = (n) => { while (n && n.parent) n = n.parent; return n; }, root = top(dev.hero()), clean = (x) => String(x).replace(/^mixamorig:?/, '').replace(/(_c\d+)+$/, '').replace(/_p\d+$/, '');
    const sk = scene.skeletons.find((s) => s.bones.some((b) => { const t = b.getTransformNode(); return t && t.isDescendantOf(root); })), by = new Map(sk.bones.map((b) => b.getTransformNode()).filter(Boolean).map((n) => [clean(n.name), n])), hips = by.get('Hips'), V3 = hips.getAbsolutePosition().constructor, Q4 = hips.rotationQuaternion.constructor;
    const chain = []; for (let p = hips.parent; p; p = p.parent) chain.unshift(p); const others = scene.skeletons.filter((x) => x !== sk).map((x) => top(x.bones[0].getTransformNode())).filter((r) => r && r !== root), ball = () => scene.getMeshByName('ball');
    const F = window.__again = { cut: null, i: 0, url: '', cam: null }; let back = null, probe = null;
    scene.onBeforeRenderObservable.add(() => {
      if (!F.cut) return; draw = true; const c = F.cut, o = F.look;
      if (!probe) { probe = scene.activeCamera.clone("againCam"); probe.detachControl && probe.detachControl(); probe.lockedTarget = null; probe.fov = 0.72; probe.minZ = 0.1; }
      const at = c.frames[F.i], h = F.path[F.i], eye = new V3(h[0] + Math.sin(o.a) * o.far, o.up, h[2] + Math.cos(o.a) * o.far), to = new V3(h[0], o.at, h[2]); probe.parent = null; if (probe.setPosition) { probe.setTarget(to); probe.setPosition(eye); } else { probe.position.copyFrom(eye); probe.setTarget(to); }
      F.was = scene.activeCamera; scene.activeCamera = probe; void at;
      F.hid = scene.meshes.filter((m) => m.isVisible && (/^(player_ring|player_tag|shot_meter|fr_shock)/.test(m.name) || others.some((r) => m.isDescendantOf(r)) || (at.ball === null && (m === ball() || m.isDescendantOf(ball()))))); for (const m of F.hid) m.isVisible = false;
    });
    const put = () => {
      if (!F.cut || back) return; const c = F.cut, f = c.frames[F.i], b = ball(); back = [];
      const keep = (n) => back.push([n, n.position.clone(), n.rotationQuaternion.clone(), n.scaling.clone()]); keep(root); for (const n of by.values()) keep(n); for (const n of chain.slice(1)) if (n.rotationQuaternion) keep(n);
      root.position.fromArray(f.root); root.rotationQuaternion = Q4.FromArray(f.root, 3).normalize();
      if (c.still) { root.scaling.fromArray(c.still.chain[0].s); c.still.chain.slice(1).forEach((s, k) => { const n = chain[k + 1]; if (n && n.rotationQuaternion) { n.position.fromArray(s.p); n.rotationQuaternion = Q4.FromArray(s.q); n.scaling.fromArray(s.s); } }); for (const s of c.still.bones) { const n = by.get(s.name); if (n) { n.position.fromArray(s.p); n.scaling.fromArray(s.s); } } }
      hips.position.fromArray(f.hips); c.names.forEach((nm, k) => { const n = by.get(nm); if (n) n.rotationQuaternion = Q4.FromArray(f.q, k * 4).normalize(); });
      if (b && f.ball) { F.ballWas = [b, b.parent, b.position.clone()]; b.parent = null; b.position.fromArray(f.ball); b.computeWorldMatrix(true); }
      root.computeWorldMatrix(true); for (const n of root.getDescendants(false)) n.computeWorldMatrix(true); for (const x of sk.bones) x.markAsDirty?.();
    };
    const obs = scene.onBeforeCameraRenderObservable.add(put); scene.onAfterAnimationsObservable.add(() => scene.onBeforeCameraRenderObservable.makeObserverBottomPriority(obs));
    scene.onAfterRenderObservable.add(() => {
      if (!F.cut) return; F.url = scene.getEngine().getRenderingCanvas().toDataURL('image/jpeg', 0.92);
      for (const [n, p, q, s] of back ?? []) { n.position.copyFrom(p); n.rotationQuaternion = q; n.scaling.copyFrom(s); } back = null; if (F.ballWas) { const [b, p, x] = F.ballWas; b.parent = p; b.position.copyFrom(x); F.ballWas = null; } for (const m of F.hid ?? []) m.isVisible = true; scene.activeCamera = F.was; draw = false;
    }, undefined, true);
  });
  await runFrames(40);
  for (const cut of JSON.parse(process.env.CUTS)) for (const [tag, file] of Object.entries(cut.files)) {
    const dir = path.join(OUT, `${cut.name}-${tag}`); if (fs.existsSync(path.join(dir, 'ok'))) continue; fs.mkdirSync(dir, { recursive: true });
    const c = JSON.parse(fs.readFileSync(file, 'utf8')); c.names ??= c.still.names; const n = c.frames.length, m = c.frames[n >> 1].root, yaw = Math.atan2(2 * (m[3] * m[5] + m[6] * m[4]), 1 - 2 * (m[3] * m[3] + m[4] * m[4])), sm = c.frames.map((_, i) => { const w = c.frames.slice(Math.max(0, i - 8), i + 9); return [0, 1, 2].map((k) => w.reduce((s, f) => s + f.root[k], 0) / w.length); });
    await ev(([c, path, look]) => { Object.assign(window.__again, { cut: c, path, look, i: 0 }); }, [c, sm, { a: yaw + (cut.az ?? 90) * Math.PI / 180, far: cut.far ?? 3.1, up: cut.up ?? 1.3, at: cut.at ?? 1.0 }]);
    for (let i = 0; i < n; i++) { await ev((i) => { window.__again.i = i; }, i); await runFrames(1); const u = await ev(() => window.__again.url); fs.writeFileSync(path.join(dir, String(i).padStart(3, '0') + '.jpg'), Buffer.from(u.split(',')[1], 'base64')); }
    await ev(() => { window.__again.cut = null; }); fs.writeFileSync(path.join(dir, 'ok'), String(n)); say(`${cut.name} ${tag}: ${n} pictures`);
  }
}
