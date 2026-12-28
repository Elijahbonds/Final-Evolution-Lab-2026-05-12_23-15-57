// lane/motion-clips: A HIT, FILMED AT GAME DISTANCE. Plays a fight mode on the deterministic rig (../hoops-gap/drive.mjs `ext`, ANY_MODE=1): walks at the
// nearest foe and strikes with one button, and writes every second frame from the first blow that lands on, with what each body was playing.
//   ANY_MODE=1 EXT=scripts/probes/motion-bar/hit-ext.mjs TAG=light HIT_BTN=A HITS=3 node scripts/probes/hoops-gap/drive.mjs karate ext <out>
//   env: HIT_BTN (A light, B, Y heavy)  HITS (blows to film, 3)  HIT_TAIL (frames after each, 40)  HIT_MAX (frames to look for them in, 1500)
// Writes <out>/hit-<mode>-<TAG>/NNNN.jpg and .json { pics: [[frame, foe's x, y on screen 0..1, clips on the foe]], hits: [[frame, clip]] }.
import fs from 'node:fs';
import path from 'node:path';
export default async function ({ ev, runFrames, say, result, MODE, OUT }) {
  const TAG = process.env.TAG || 'run', BTN = process.env.HIT_BTN || 'A', TAIL = Number(process.env.HIT_TAIL ?? 40), HITS = Number(process.env.HITS ?? 3), MAX = Number(process.env.HIT_MAX ?? 1500);
  await ev(() => { window.__drawOn = true; });   // (LOAD_NODRAW=1: nothing was drawn while it loaded; from here `draw` below decides)
  await runFrames(60);
  await ev(([TAIL]) => {
    const dev = window.__FEL_DEV__, scene = dev.scene, top = (n) => { while (n && n.parent) n = n.parent; return n; }, hero = top(dev.hero()), M = window.__hit = { F: 0, until: -1, pics: [], hits: [], seen: new Map() };
    let draw = false; for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) { const o = WebGL2RenderingContext.prototype[k]; WebGL2RenderingContext.prototype[k] = function (...a) { if (draw) return o.apply(this, a); }; }
    const gid = CanvasRenderingContext2D.prototype.getImageData; CanvasRenderingContext2D.prototype.getImageData = function (x, y, w, h, ...r) { const d = gid.call(this, x, y, w, h, ...r); if (w === 64 && h === 64) for (let i = 0; i < d.data.length; i++) d.data[i] = 128; return d; };
    const RE = /hit_react|stagger|knockdown/;
    M.foe = () => { const h = hero.getAbsolutePosition(); let b = null, bd = 1e9; for (const g of scene.animationGroups) { if (!g.isPlaying) continue; const t = g.targetedAnimations[0] && g.targetedAnimations[0].target, r = t && t.parent ? top(t) : null; if (!r || r === hero || !r.isEnabled() || !t.isEnabled()) continue; const p = r.getAbsolutePosition(), d = Math.hypot(p.x - h.x, p.z - h.z); if (d < bd && d > 0.05) { bd = d; b = r; } } return b && { x: b.getAbsolutePosition().x - h.x, z: b.getAbsolutePosition().z - h.z, d: bd }; };
    scene.onBeforeRenderObservable.add(() => {
      const now = new Map(); for (const g of scene.animationGroups) if (g.isPlaying && RE.test(g.name)) { const t = g.targetedAnimations[0] && g.targetedAnimations[0].target, r = t && top(t); if (r && r !== hero) now.set(g.uniqueId, [g.name, r]); }
      for (const [k, v] of now) if (!M.seen.has(k)) { M.hits.push([M.F, v[0].replace(/_c\d+$/, '')]); M.body = v[1]; M.until = M.F + TAIL; }
      M.seen = now; draw = M.F <= M.until && M.F % 2 === 0;
    });
    scene.onAfterRenderObservable.add(() => {
      if (draw && M.body) { const c = scene.getEngine().getRenderingCanvas(), cam = scene.activeCamera, p = M.body.getAbsolutePosition().clone(); p.y += 1; const v = p.constructor.TransformCoordinates(p, cam.getTransformationMatrix());
        const on = scene.animationGroups.filter((g) => g.isPlaying && g.targetedAnimations[0] && top(g.targetedAnimations[0].target) === M.body).map((g) => `${g.name.replace(/_c\d+$/, '')}@${(g.weight < 0 ? 1 : g.weight).toFixed(2)}`).join(' ');
        M.pics.push([M.F, (v.x + 1) / 2, (1 - v.y) / 2, on, c.toDataURL('image/jpeg', 0.8)]); }
      M.F++;
    }, undefined, true);
  }, [TAIL]);
  const bus = (e) => ev((x) => window.__bus.emit(x), e); let n = 0;
  while (n < MAX) {
    const s = await ev(() => { const M = window.__hit, cam = window.__FEL_DEV__.scene.activeCamera, f = M.foe(); let d = null; if (f) { const v = cam.getForwardRay ? cam.getForwardRay().direction : { x: 0, z: 1 }, l = Math.hypot(v.x, v.z) || 1, fx = v.x / l, fz = v.z / l; d = [(f.x * fz - f.z * fx) / f.d, (f.x * fx + f.z * fz) / f.d, f.d]; } return { hits: M.hits.length, F: M.F, until: M.until, d }; });
    if (s.hits >= HITS && s.F > s.until) break;
    if (!s.d || s.d[2] < 1.3) { await bus({ t: 'stick', side: 'L', x: 0, y: 0 }); } else await bus({ t: 'stick', side: 'L', x: s.d[0], y: s.d[1] });
    if (s.d && s.d[2] < 2.6 && s.F > s.until - TAIL + 24) { await bus({ t: 'button', btn: BTN, pressed: true }); await runFrames(4); await bus({ t: 'button', btn: BTN, pressed: false }); n += 4; }
    await runFrames(8); n += 8;
  }
  const d = await ev(() => ({ pics: window.__hit.pics, hits: window.__hit.hits, F: window.__hit.F })), dir = path.join(OUT, `hit-${MODE}-${TAG}`); fs.mkdirSync(dir, { recursive: true });
  for (const p of d.pics) { fs.writeFileSync(path.join(dir, String(p[0]).padStart(4, '0') + '.jpg'), Buffer.from(p[4].split(',')[1], 'base64')); p.length = 4; }
  fs.writeFileSync(dir + '.json', JSON.stringify(d)); say(`hits ${JSON.stringify(d.hits)} in ${d.F} frames, ${d.pics.length} pictures`); result.hits = d.hits;
}
