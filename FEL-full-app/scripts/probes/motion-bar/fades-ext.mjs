// lane/motion-dunks: THE CLEAR VIEW, COUNTED (core/OccluderFade): how many meshes it holds see-through on every frame of a run with the same presses,
// and, for the last two seconds, with a KNOWN thing in the way (a box half way between the camera and the hero): `control` 0 = the fade does not run
// in this mode (1v1, 3v3 and the dunk are off it, OCCLUDER_FADE_OFF), so a count of 0 there says nothing about the rule.
//   ANY_MODE=1 EXT=scripts/probes/motion-bar/fades-ext.mjs FRAMES=1800 TAG=new node scripts/probes/hoops-gap/drive.mjs soccer ext <out>
import fs from 'node:fs';
export default async function ({ ev, runFrames, say, OUT }) {
  const N = Number(process.env.FRAMES || 1800), emit = (e) => ev((e) => window.__bus.emit(e), e);
  await runFrames(60);
  await ev(() => {
    const dev = window.__FEL_DEV__, scene = dev.scene, L = window.__fades = { held: [], control: 0, ctl: false, names: {} }; let box = null, was = new Set();
    scene.onAfterRenderObservable.add(() => {
      const n = dev.occluders(), hero = dev.hero(); if (!hero) return; const h = hero.getAbsolutePosition(), c = scene.activeCamera.globalPosition;
      if (!L.ctl) { L.held.push(n); if (n) { const now = new Set(scene.meshes.filter((m) => m.visibility < 0.999 && m.visibility > 0.2 && m.isEnabled()).map((m) => m.name)); for (const k of now) if (!was.has(k)) L.names[k] = (L.names[k] || 0) + 1; was = now; } else was = new Set(); return; }
      if (!box) { const m = scene.meshes.find((x) => x.geometry && !x.skeleton && x.getClassName() === 'Mesh' && x.getTotalVertices() >= 24 && x.getTotalVertices() < 60 && x.isEnabled() && !(x.thinInstanceCount > 0) && x.material && (x.material.alpha ?? 1) >= 0.9); if (!m) return; box = m.clone('probe_ctrl', null); box.parent = null; box.rotationQuaternion = null; box.isVisible = true; box.visibility = 1; box.metadata = null; const r = m.getBoundingInfo().boundingBox.extendSize; for (const k of ['x', 'y', 'z']) box.scaling[k] = 0.6 / Math.max(r[k], 0.01); box.setEnabled(true); }
      box.position.set((c.x + h.x) / 2, (c.y + h.y + 1.1) / 2, (c.z + h.z) / 2); L.control = Math.max(L.control, n);
    });
  });
  const WAY = [[0, -1], [1, 0], [0, 1], [-1, 0], [0.7, -0.7], [-0.7, -0.7]];
  for (let f = 0, k = 0; f < N; f += 90, k++) { const [x, y] = WAY[k % WAY.length]; await emit({ t: 'stick', side: 'L', x, y }); await runFrames(45); await emit({ t: 'button', btn: 'A', pressed: true }); await runFrames(5); await emit({ t: 'button', btn: 'A', pressed: false }); await runFrames(40); }
  await ev(() => { window.__fades.ctl = true; }); await runFrames(120);
  const L = await ev(() => window.__fades), h = L.held, sum = { frames: h.length, withFade: h.filter((x) => x > 0).length, starts: h.filter((x, i) => i && x > h[i - 1]).length, most: Math.max(0, ...h), control: L.control, names: L.names };
  say(JSON.stringify(sum)); fs.writeFileSync(`${OUT}-fades-${process.env.TAG || 'run'}.json`, JSON.stringify({ ...sum, held: h }));
}
