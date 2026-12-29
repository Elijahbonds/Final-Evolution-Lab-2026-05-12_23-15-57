// lane/motion-3v3: CHOSEN MOMENTS OF A GAME, FILMED. ../hoops-anim/anim-ext.mjs as it is (the same bot, the same seed, so the same game as an undrawn
// run), drawing only round the frames named. Find the frames in a dump of the same seed first (AE_DUMP=1), then:
//   SHOTS_AT=412,1370 EXT=scripts/probes/motion-bar/cut-ext.mjs WD_OFF=1 SEED=7 FRAMES=1500 TAG=on FEEL='{...}' node scripts/probes/hoops-gap/drive.mjs threevthree ext <out>
//   env: SHOT_BEFORE / SHOT_AFTER (frames round each, 24 / 40)  SHOT_EVERY (1)
// Writes <out>/shots-<TAG>/<frame asked>-NNN.jpg and meta.json: { frame asked: [[frame, the player's hips on screen x, y 0..1, his height on screen 0..1]] }.
import fs from 'node:fs';
import path from 'node:path';
import base from '../hoops-anim/anim-ext.mjs';
export default async function (o) {
  const n = (k, d) => Number(process.env[k] ?? d), AT = (process.env.SHOTS_AT ?? '').split(',').filter(Boolean).map(Number); let armed = false; const run = o.runFrames;
  await o.ev(() => {
    window.__shotDraw = false;   // (never with LOAD_NODRAW=1: what the engine draws once while it loads, reflections and still shadows, then stays black)
    for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements', 'multiDrawElements', 'multiDrawArrays', 'clear', 'blitFramebuffer']) if (C.prototype[k]) { const f = C.prototype[k]; C.prototype[k] = function (...a) { if (window.__shotDraw) return f.apply(this, a); }; }
    const gid = CanvasRenderingContext2D.prototype.getImageData; CanvasRenderingContext2D.prototype.getImageData = function (x, y, w, h, ...r) { const d = gid.call(this, x, y, w, h, ...r); if (w === 64 && h === 64) d.data.fill(128); return d; };   // (the watchdog's sample of an undrawn canvas)
  });
  const arm = () => o.ev(([AT, B, A, EV]) => {
    const scene = window.__FEL_DEV__.scene, AE = window.__ae, S = window.__shots = [], want = (F) => AT.find((a) => F >= a - B && F <= a + A && (F - a + B) % EV === 0);
    const near = () => { window.__shotDraw = AT.some((a) => AE.F >= a - B - 3 && AE.F <= a + A); }; near(); scene.onBeforeRenderObservable.add(near);
    scene.onAfterRenderObservable.add(() => {
      const F = AE.F - 1, a = AE.rec ? want(F) : undefined; if (a === undefined) return; const p = AE.hipsAt(0), T = scene.getTransformMatrix().m;
      const at = (y) => { const w = p.x * T[3] + y * T[7] + p.z * T[11] + T[15]; return [(( p.x * T[0] + y * T[4] + p.z * T[8] + T[12]) / w + 1) / 2, (1 - (p.x * T[1] + y * T[5] + p.z * T[9] + T[13]) / w) / 2]; }, m = at(p.y);
      S.push([a, F, m[0], m[1], Math.abs(at(0)[1] - at(1.9)[1]), scene.getEngine().getRenderingCanvas().toDataURL('image/jpeg', 0.9)]);
    });
  }, [AT, n('SHOT_BEFORE', 24), n('SHOT_AFTER', 40), n('SHOT_EVERY', 1)]);
  await base({ ...o, runFrames: async (...a) => { if (!armed) { armed = true; await arm(); } return run(...a); } });
  const S = await o.ev(() => window.__shots), dir = path.join(o.OUT, `shots-${process.env.TAG || 'run'}`), meta = {}; fs.mkdirSync(dir, { recursive: true });
  for (const [a, F, x, y, h, url] of S) { const m = (meta[a] ??= []); fs.writeFileSync(path.join(dir, `${a}-${String(m.length).padStart(3, '0')}.jpg`), Buffer.from(url.split(',')[1], 'base64')); m.push([F, x, y, h]); }
  fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta)); o.say(`shots ${S.length}`);
}
