// lane/motion-bar: THE MOTION OF ANY MODE. Plays a mode on the deterministic rig (../hoops-gap/drive.mjs `ext`, ANY_MODE=1) with a plain
// script of presses, the same on every run, and writes what every body's bones did, for pops.py.
//   ANY_MODE=1 EXT=scripts/probes/motion-bar/any-ext.mjs TAG=base FEEL='{}' node scripts/probes/hoops-gap/drive.mjs threepoint ext <out>
//   env: MB_LAYERS=LeftHand,.. (which layer turned these bones: <out>/any-<mode>-<TAG>-layers.json) FRAMES (1800 = 30 s) MB_PLAY (shoot | dunk | mash, default by the mode) MB_PICS (pictures of the hero, 0) MB_BODIES (4)
// Writes <out>/any-<mode>-<TAG>.json (the drawn turns, base64) and, with MB_PICS, <out>/any-<mode>-<TAG>/NN.jpg. Only those frames are drawn.
import fs from 'node:fs';
import path from 'node:path';
export default async function ({ ev, runFrames, say, result, MODE, OUT }) {
  const FRAMES = Number(process.env.FRAMES ?? 1800), TAG = process.env.TAG || 'run', PICS = Number(process.env.MB_PICS ?? 0), BODIES = Number(process.env.MB_BODIES ?? 4);
  const PLAY = process.env.MB_PLAY ?? (/^three/.test(MODE) ? 'shoot' : /^dunk/.test(MODE) ? 'dunk' : 'mash');
  await runFrames(40);
  const ids = await ev(([MAXF, PICS, BODIES]) => {
    const dev = window.__FEL_DEV__, scene = dev.scene, top = (n) => { while (n && n.parent) n = n.parent; return n; }, clean = (n) => String(n).replace(/^mixamorig:?/, '').replace(/(_c\d+)+$/, '').replace(/_p\d+$/, '');
    const WATCH = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'RightShoulder', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot'], NW = WATCH.length;
    const hero = top(dev.hero && dev.hero()); const B = [];
    for (const sk of scene.skeletons) {
      const by = new Map(); for (const b of sk.bones) { const t = b.getTransformNode(); if (t) by.set(clean(t.name), t); }
      if (!by.get('Hips') || !by.get('LeftFoot') || !by.get('RightHand') || !by.get('Hips').isEnabled()) continue;
      const root = top(by.get('Hips')); if (B.some((b) => b.root === root)) continue; B.push({ root, by, w: WATCH.map((n) => by.get(n) || null), id: root === hero ? 'me' : root.name });
    }
    B.sort((a, b) => (b.id === 'me') - (a.id === 'me')); B.length = Math.min(B.length, BODIES); const NB = B.length, K = 10;
    const q = new Float32Array(MAXF * NB * NW * 4), pos = new Float32Array(MAXF * NB * K), clip = new Int16Array(MAXF * NB).fill(-1), names = [], ix = new Map(), nid = (n) => { if (!ix.has(n)) { ix.set(n, names.length); names.push(n); } return ix.get(n); };
    const owner = new WeakMap(), of = (g) => { let k = owner.get(g); if (k !== undefined) return k; const t = g.targetedAnimations[0]?.target; k = B.findIndex((b) => t && t.isDescendantOf && t.isDescendantOf(b.root)); owner.set(g, k); return k; };
    let draw = PICS < 0; for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) { const o = WebGL2RenderingContext.prototype[k]; WebGL2RenderingContext.prototype[k] = function (...a) { if (draw) return o.apply(this, a); }; }
    const gid = CanvasRenderingContext2D.prototype.getImageData; CanvasRenderingContext2D.prototype.getImageData = function (x, y, w, h, ...r) { const d = gid.call(this, x, y, w, h, ...r); if (w === 64 && h === 64) for (let i = 0; i < d.data.length; i++) d.data[i] = 128; return d; };
    const M = window.__any = { F: 0, on: true, out: [], names, press: [], every: PICS > 0 ? Math.floor(MAXF / PICS) : 0 };
    scene.onBeforeRenderObservable.add(() => { draw = !!M.every && M.on && M.F % M.every === M.every - 1; });
    scene.onAfterRenderObservable.add(() => {
      if (!M.on || M.F >= MAXF) return; const F = M.F, best = new Float32Array(NB);
      for (let b = 0; b < NB; b++) {
        for (let j = 0; j < NW; j++) { const t = B[b].w[j], o = ((F * NB + b) * NW + j) * 4; if (!t) { q[o] = NaN; continue; } const r = t.rotationQuaternion || t.rotation.toQuaternion(); q[o] = r.x; q[o + 1] = r.y; q[o + 2] = r.z; q[o + 3] = r.w; }
        const o = (F * NB + b) * K, r = B[b].root.getAbsolutePosition(), l = B[b].by.get('LeftFoot').getAbsolutePosition(), g = B[b].by.get('RightFoot').getAbsolutePosition(), m = B[b].root.getWorldMatrix().m; pos.set([r.x, r.y, r.z, Math.atan2(m[8], m[10]), l.x, l.y, l.z, g.x, g.y, g.z], o);
      }
      for (const g of scene.animationGroups) { if (!g.isPlaying) continue; const b = of(g); if (b < 0) continue; const w = g.weight < 0 ? 1 : g.weight; if (w > best[b]) { best[b] = w; clip[F * NB + b] = nid(g.name.replace(/_c\d+$/, '')); } }
      if (draw) { const c = scene.getEngine().getRenderingCanvas(), h = B[0].by.get('Hips').getAbsolutePosition(), cam = scene.activeCamera, v = h.constructor.TransformCoordinates(h, cam.getTransformationMatrix()); M.out.push([F, (v.x + 1) / 2, (1 - v.y) / 2, Math.hypot(cam.globalPosition.x - h.x, cam.globalPosition.y - h.y, cam.globalPosition.z - h.z), cam.fov, c.toDataURL('image/jpeg', 0.85)]); }
      M.F++;
    }, undefined, true);
    const bus = window.__bus; M.emit = (e) => { if (e.t === 'button' && e.pressed) M.press.push([M.F, e.btn]); bus.emit(e); };
    M.dump = () => { const b64 = (a, n) => { const u = new Uint8Array(a.buffer, 0, n); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }; return { frames: M.F, NB, NW, K, watch: WATCH, ids: B.map((b) => b.id), names, clipId: Array.from(clip.subarray(0, M.F * NB)), qd: b64(q, M.F * NB * NW * 16), pos: b64(pos, M.F * NB * K * 4), press: M.press }; };
    return B.map((b) => b.id);
  }, [FRAMES, PICS, BODIES]);
  // MB_LAYERS=LeftHand,LeftForeArm: which layer turned these bones of the player, frame by frame (every observer that runs after the clips is wrapped)
  if (process.env.MB_LAYERS) await ev((names) => {
    const M = window.__any, scene = window.__FEL_DEV__.scene, top = (n) => { while (n && n.parent) n = n.parent; return n; }, root = top(window.__FEL_DEV__.hero()), clean = (n) => String(n).replace(/^mixamorig:?/, '').replace(/(_c\d+)+$/, '').replace(/_p\d+$/, '');
    const all = scene.skeletons.flatMap((s) => s.bones).map((b) => b.getTransformNode()).filter((t) => t && t.isDescendantOf(root)), nodes = names.map((n) => all.find((t) => clean(t.name) === n));
    const L = M.layers = { names, labels: ['before clips', 'clips'], rows: [] }, read = () => nodes.map((t) => { const q = t.rotationQuaternion; return q ? [q.x, q.y, q.z, q.w].map((v) => Math.round(v * 1e4) / 1e4) : null; });
    let last = read(); const put = (id) => { const q = read(); q.forEach((v, i) => { if (v && last[i] && v.some((x, k) => Math.abs(x - last[i][k]) > 2e-4)) L.rows.push([M.F, id, i, ...v]); }); last = q; };
    const wrap = (obs, name) => { const go = obs.notifyObservers; obs.notifyObservers = function (...a) { put(1); for (const ob of [...this._observers]) if (!ob.__w) { const f = ob.callback, id = L.labels.push(`${name}: ${String(f).replace(/\s+/g, ' ').slice(0, 220)}`) - 1; ob.__w = true; ob.callback = function (...x) { const r = f.apply(this, x); put(id); return r; }; } return go.apply(this, a); }; };
    wrap(scene.onBeforeAnimationsObservable, 'beforeAnimations'); wrap(scene.onAfterAnimationsObservable, 'afterAnimations'); wrap(scene.onBeforeRenderObservable, 'beforeRender'); wrap(scene.onBeforeActiveMeshesEvaluationObservable, 'beforeMeshes'); wrap(scene.onAfterRenderObservable, 'afterRender');
  }, process.env.MB_LAYERS.split(','));
  say('bodies ' + ids.join(', ')); const btn = (b, on) => ev(([b, on]) => window.__any.emit({ t: 'button', btn: b, pressed: on }), [b, on]), stick = (x, y, side = 'L') => ev(([x, y, side]) => window.__any.emit({ t: 'stick', side, x, y }), [x, y, side]), turbo = (v) => ev((v) => window.__any.emit({ t: 'trigger', side: 'R', value: v }), v);
  let left = FRAMES; const go = async (n) => { n = Math.min(n, left); if (n > 0) { await runFrames(n); left -= n; } }; const tap = async (b, hold) => { await btn(b, true); await go(hold); await btn(b, false); };
  const DIRS = [[0, 1], [1, 0], [0, -1], [-1, 0], [0.7, 0.7], [-0.7, 0.7]]; let k = 0;
  while (left > 0) {
    if (PLAY === 'shoot') { await tap('X', 34); await go(56); }
    else if (PLAY === 'dunk') { await turbo(1); await stick(0, 1); await go(50); await tap('X', 24); await go(12); await stick(k % 2 ? 1 : -1, 0, 'R'); await go(10); await stick(0, 0, 'R'); await go(24); await tap('X', 8); await stick(0, 0); await turbo(0); await go(70); }
    else { const d = DIRS[k % DIRS.length]; await stick(d[0], d[1]); await go(40); await tap(['X', 'A', 'B', 'Y'][k % 4], 12); await go(28); await stick(0, 0); await go(14); }
    k++;
  }
  const d = await ev(() => { window.__any.on = false; return { ...window.__any.dump(), pics: window.__any.out }; }); const pics = d.pics; delete d.pics;
  fs.writeFileSync(path.join(OUT, `any-${MODE}-${TAG}.json`), JSON.stringify(d));
  if (process.env.MB_LAYERS) fs.writeFileSync(path.join(OUT, `any-${MODE}-${TAG}-layers.json`), await ev(() => JSON.stringify(window.__any.layers)));
  if (pics.length) { const dir = path.join(OUT, `any-${MODE}-${TAG}`); fs.mkdirSync(dir, { recursive: true }); pics.forEach((p, i) => fs.writeFileSync(path.join(dir, String(i).padStart(2, '0') + '.jpg'), Buffer.from(p[5].split(',')[1], 'base64'))); fs.writeFileSync(path.join(dir, 'at.json'), JSON.stringify(pics.map((p) => p.slice(0, 5)))); }
  result.any = { frames: d.frames, ids: d.ids };
}
