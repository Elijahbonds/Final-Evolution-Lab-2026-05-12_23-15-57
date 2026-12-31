// lane/motion-on: A REAL GAME, FILMED AT THE PLAYER'S CAMERA. The same presses as play-ext.mjs (hoops-anim/anim-ext.mjs), one picture every PF_EVERY frames from PF_FROM to PF_TO; nothing
// else is drawn, so the play is the one the counts are read from.
//   WD_OFF=1 VIEW=640x720 AE_FORCE=def,off SEED=8 FRAMES=900 PF_EVERY=2 TAG=on EXT=scripts/probes/motion-bar/play-film.mjs node scripts/probes/hoops-gap/drive.mjs threevthree|onevone ext <out>
// (LOAD_NODRAW stays off: the light's own pictures are made while the mode loads, and without them the court is black.)
// PF_WHO=foe|mate0|foe1…: a close camera on that body for the drawn frames, PF_M metres off on the player's side (put back after each picture, so the play is not touched).
// Writes <out>/film-<TAG>/NNNN.jpg, named by the game's frame.
import fs from 'node:fs';
import path from 'node:path';
const base = (await import(process.env.PF_BASE || '../hoops-anim/anim-ext.mjs')).default;   // PF_BASE=../hoops-gap/def-feet-ext.mjs: that recorder's game instead (DF_FORCE)
export default async function (o) {
  const dir = path.join(o.OUT, `film-${process.env.TAG || 'run'}`); fs.mkdirSync(dir, { recursive: true }); let armed = false; const run = o.runFrames;
  const arm = () => o.ev(([FROM, TO, EVERY, WHO, DIST, MODE]) => {
    const gid = CanvasRenderingContext2D.prototype.getImageData; CanvasRenderingContext2D.prototype.getImageData = function (x, y, w, h, ...r) { const d = gid.call(this, x, y, w, h, ...r); if (w === 64 && h === 64) d.data.fill(128); return d; };
    const scene = window.__FEL_DEV__.scene, P = window.__pf = [], AE = window.__ae ?? window.__df, S = scene.metadata[MODE], top = (n) => { while (n && n.parent) n = n.parent; return n; }, who = () => top(WHO === 'foe' ? S.foeRoot : S.jobs().find((j) => j.id === WHO)?.root), due = () => AE.rec && AE.F >= FROM && AE.F < TO && (AE.F - FROM) % EVERY === 0; let f = -1, draw = false, kept = null;
    for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements', 'clear', 'blitFramebuffer']) if (C?.prototype[k]) { const g = C.prototype[k]; C.prototype[k] = function (...a) { if (draw) return g.apply(this, a); }; }
    scene.onBeforeRenderObservable.add(() => { f = due() ? AE.F : -1; draw = f >= 0; if (!draw || !WHO) return;
      const c = scene.activeCamera, b = who().getAbsolutePosition(), dx = c.position.x - b.x, dz = c.position.z - b.z, l = Math.hypot(dx, dz) || 1, V = c.position.constructor;
      kept = [c, c.position.clone(), c.rotation.clone(), c.rotationQuaternion && c.rotationQuaternion.clone(), c.fov]; c.position.copyFrom(new V(b.x + dx / l * DIST, b.y + 1.05, b.z + dz / l * DIST)); c.fov = 0.72; c.setTarget(new V(b.x, b.y + 0.85, b.z)); c.computeWorldMatrix(true); });
    scene.onAfterRenderObservable.add(() => { if (f >= 0) P.push([f, scene.getEngine().getRenderingCanvas().toDataURL('image/jpeg', 0.9)]); draw = false; if (kept) { const [c, p, r, q, v] = kept; c.position.copyFrom(p); c.rotation.copyFrom(r); if (q) c.rotationQuaternion.copyFrom(q); c.fov = v; c.computeWorldMatrix(true); kept = null; } });
  }, [Number(process.env.PF_FROM ?? 0), Number(process.env.PF_TO ?? 1e9), Number(process.env.PF_EVERY ?? 2), process.env.PF_WHO ?? '', Number(process.env.PF_M ?? 3.4), o.MODE]);
  await base({ ...o, runFrames: async (n, ...a) => { if (!armed) { armed = true; await arm(); } const r = await run(n, ...a); for (const [f, d] of await o.ev(() => window.__pf.splice(0))) fs.writeFileSync(path.join(dir, `${String(f).padStart(4, '0')}.jpg`), Buffer.from(d.split(',')[1], 'base64')); return r; } });
}
