// lane/motion-on: A REAL GAME, FILMED AT THE PLAYER'S CAMERA. The same presses as play-ext.mjs (hoops-anim/anim-ext.mjs), one picture every PF_EVERY frames from PF_FROM to PF_TO; nothing
// else is drawn, so the play is the one the counts are read from.
//   WD_OFF=1 VIEW=640x720 AE_FORCE=def,off SEED=8 FRAMES=900 PF_EVERY=2 TAG=on EXT=scripts/probes/motion-bar/play-film.mjs node scripts/probes/hoops-gap/drive.mjs threevthree|onevone ext <out>
// (LOAD_NODRAW stays off: the light's own pictures are made while the mode loads, and without them the court is black.)
// Writes <out>/film-<TAG>/NNNN.jpg, named by the game's frame.
import fs from 'node:fs';
import path from 'node:path';
import base from '../hoops-anim/anim-ext.mjs';
export default async function (o) {
  const dir = path.join(o.OUT, `film-${process.env.TAG || 'run'}`); fs.mkdirSync(dir, { recursive: true }); let armed = false; const run = o.runFrames;
  const arm = () => o.ev(([FROM, TO, EVERY]) => {
    const gid = CanvasRenderingContext2D.prototype.getImageData; CanvasRenderingContext2D.prototype.getImageData = function (x, y, w, h, ...r) { const d = gid.call(this, x, y, w, h, ...r); if (w === 64 && h === 64) d.data.fill(128); return d; };
    const scene = window.__FEL_DEV__.scene, P = window.__pf = [], AE = window.__ae, due = () => AE.rec && AE.F >= FROM && AE.F < TO && (AE.F - FROM) % EVERY === 0; let f = -1, draw = false;
    for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements', 'clear', 'blitFramebuffer']) if (C?.prototype[k]) { const g = C.prototype[k]; C.prototype[k] = function (...a) { if (draw) return g.apply(this, a); }; }
    scene.onBeforeRenderObservable.add(() => { f = due() ? AE.F : -1; draw = f >= 0; });
    scene.onAfterRenderObservable.add(() => { if (f >= 0) P.push([f, scene.getEngine().getRenderingCanvas().toDataURL('image/jpeg', 0.9)]); draw = false; });
  }, [Number(process.env.PF_FROM ?? 0), Number(process.env.PF_TO ?? 1e9), Number(process.env.PF_EVERY ?? 2)]);
  await base({ ...o, runFrames: async (n, ...a) => { if (!armed) { armed = true; await arm(); } const r = await run(n, ...a); for (const [f, d] of await o.ev(() => window.__pf.splice(0))) fs.writeFileSync(path.join(dir, `${String(f).padStart(4, '0')}.jpg`), Buffer.from(d.split(',')[1], 'base64')); return r; } });
}
