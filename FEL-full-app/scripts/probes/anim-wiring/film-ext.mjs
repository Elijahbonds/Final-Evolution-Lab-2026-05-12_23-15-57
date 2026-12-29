// TODAY BESIDE NEW, ANY MODE (lane/anim-wiring): the real mode on the deterministic rig (../hoops-gap/drive.mjs `ext`, ANY_MODE=1), a bot
// in the page with its own dice, and a close camera on whichever body starts a wanted clip. The other build is then filmed at the SAME
// frames, on the SAME body, from the SAME side (AW_AT), so a pair shows what the wiring changed and nothing else.
//   new:   ANY_MODE=1 EXT=…/film-ext.mjs AW_WANT='football_catch|football_block' TAG=new PAGE=new node scripts/probes/hoops-gap/drive.mjs football ext <out>
//   today: ANY_MODE=1 EXT=…/film-ext.mjs AW_AT=<out>/film-football-new.json     TAG=old PAGE=old node … football ext <out>
//   then:  python3 scripts/probes/anim-wiring/film-sheet.py <out> football [clip…]
//   env: FRAMES (1500) AW_PER (films a clip, 1) AW_PICS (8) AW_EVERY (frames between pictures, 5) AW_BOT (mash | alt | hold:<btn>…) AW_SEED (1)
//        AW_LOG=1 (no pictures: only which clip started on which body and when) AW_DIST (metres, 3.4) AW_JS (a file run in the page each frame, f(g))
// Writes film-<mode>-<TAG>.json { starts, films: [{ clip, body, f0, yaw, at: [root x, z] , pics }] } and film-<mode>-<TAG>/<n>-<clip>-<k>.jpg
import fs from 'node:fs';
import path from 'node:path';
export default async function ({ ev, runFrames, say, result, MODE, OUT }) {
  const E = process.env, FRAMES = Number(E.FRAMES ?? 1500), TAG = E.TAG || 'run', at = E.AW_AT ? JSON.parse(fs.readFileSync(E.AW_AT, 'utf8')).films : null;
  await ev(({ want, per, npic, every, bot, seed, log, dist, js, at }) => {
    const dev = window.__FEL_DEV__, scene = dev.scene, engine = scene.getEngine(), top = (n) => { while (n && n.parent) n = n.parent; return n; }, clean = (n) => String(n).replace(/^mixamorig:?/, '').replace(/(_c\d+)+$/, '').replace(/_p\d+$/, '');
    let draw = false; for (const C of [window.WebGL2RenderingContext]) for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) { const o = C.prototype[k]; C.prototype[k] = function (...a) { if (draw) return o.apply(this, a); }; }
    const gid = CanvasRenderingContext2D.prototype.getImageData; CanvasRenderingContext2D.prototype.getImageData = function (x, y, w, h, ...r) { const d = gid.call(this, x, y, w, h, ...r); if (w === 64 && h === 64) d.data.fill(128); return d; };   // the black-screen watch sees a grey picture
    const bodies = [], seen = new Map(), hero = () => top(dev.hero && dev.hero());
    const scan = () => { for (const sk of scene.skeletons) { if (seen.has(sk)) continue; const by = {}; for (const b of sk.bones) { const t = b.getTransformNode(); if (t) by[clean(t.name)] = t; } seen.set(sk, 1); if (!by.Hips || !by.LeftArm || !by.RightArm) continue; const root = top(by.Hips); if (bodies.some((b) => b.root === root)) continue; bodies.push({ root, by, last: '', who: root === hero() ? 'hero' : 'body' + bodies.length }); } };
    const owner = new WeakMap(), of = (g) => { let k = owner.get(g); if (k !== undefined) return k; const t = g.targetedAnimations[0] && g.targetedAnimations[0].target; k = t && t.parent !== undefined ? bodies.findIndex((b) => b.root === top(t)) : -1; if (k >= 0) owner.set(g, k); return k; };
    const M = window.__aw = { F: 0, on: true, starts: [], films: [], hud: [] }, re = want ? new RegExp('^(' + want + ')$') : null, got = {}; let cam = null, was = null, shoot = null;
    const V3 = scene.activeCamera.position.constructor;
    const yawOf = (b) => { const l = b.by.LeftArm.getAbsolutePosition(), r = b.by.RightArm.getAbsolutePosition(), rx = r.x - l.x, rz = r.z - l.z; return Math.atan2(rz, -rx); };   // which way the chest looks (read off a picture: the arms' names are the mirror of the scene's handedness)
    const aim = (f) => { const b = bodies[f.body]; if (!b) return false; const h = b.by.Hips.getAbsolutePosition(), y = f.yaw + 0.95; if (!cam) { cam = scene.activeCamera.clone('awCam'); if (cam.detachControl) cam.detachControl(); cam.parent = null; cam.lockedTarget = null; cam.inputs && cam.inputs.clear && cam.inputs.clear(); cam.minZ = 0.1; cam.fov = 0.62; }
      const T = new V3(h.x, Math.max(0.75, h.y * 0.9), h.z), P = new V3(h.x + Math.sin(y) * dist, T.y + 0.55, h.z + Math.cos(y) * dist); if (cam.setPosition) { cam.setTarget(T); cam.setPosition(P); } else { cam.position.copyFrom(P); cam.setTarget(T); } cam.getViewMatrix(true); return true; };
    scene.onBeforeRenderObservable.add(() => {   // (the pose of a frame is final only after the draw's own hooks: the wanted film is decided on the frame before)
      draw = false; shoot = null; if (!M.on || log) return;
      for (const f of M.films) { const d = M.F - f.f0; if (d >= 0 && d % every === 0 && d / every < npic) { shoot = f; break; } }
      if (shoot && aim(shoot)) { draw = true; was = scene.activeCamera; scene.activeCamera = cam; } else shoot = null;
    });
    scene.onAfterRenderObservable.add(() => {
      if (was) { if (shoot) { const p = shoot.b.root.getAbsolutePosition(); shoot.at.push([+p.x.toFixed(3), +p.y.toFixed(3), +p.z.toFixed(3)]); shoot.on.push(shoot.b.last); shoot.pics.push(engine.getRenderingCanvas().toDataURL('image/jpeg', 0.9)); } scene.activeCamera = was; was = null; } draw = false;
      if (!M.on) return; if (M.F % 30 === 0) scan();
      const best = bodies.map(() => [0, '']); for (const g of scene.animationGroups) { if (!g.isPlaying) continue; const k = of(g); if (k < 0) continue; const w = (g.weight < 0 ? 1 : g.weight) + (g.__awNew || 0); if (w >= best[k][0]) best[k] = [w, g.name.replace(/_c\d+$/, '')]; }
      for (const g of scene.animationGroups) { const k = g.isPlaying ? of(g) : -1; if (k >= 0 && !g.__awOn) { g.__awOn = 1; const c = g.name.replace(/_c\d+$/, ''); M.starts.push([M.F, bodies[k].who, c]);
        if (!at && re && re.test(c) && (got[c] || 0) < per && bodies[k].root.isEnabled()) { got[c] = (got[c] || 0) + 1; M.films.push({ clip: c, body: k, who: bodies[k].who, f0: M.F + 1 + M.films.filter((f) => M.F + 1 - f.f0 < every * npic && (M.F + 1 - f.f0) % every === 0).length, yaw: yawOf(bodies[k]), b: bodies[k], pics: [], at: [], on: [], banner: String((window.__hudNow || {}).banner || '') }); } } else if (!g.isPlaying) g.__awOn = 0; }
      bodies.forEach((b, i) => { b.last = best[i][1]; });
      if (at && M.F === 0) M.films = at.map((f) => ({ ...f, b: bodies[f.body], pics: [], at: [], on: [] }));
      M.F++; try { play(M.F / 60); } catch (e) { M.err = String(e); }
    }, undefined, true);
    // ── the bot (run.ts's, the same dice on every build) ──
    let s = seed * 7919 + 13; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }, emit = (e) => window.__bus.emit(e), rel = [], hud = () => window.__hudNow || {};
    let nStick = 0, nBtn = 0.6, nTrig = 1.1, nDpad = 3, nR = 1.7, tr = { L: 0, R: 0 }, altAt = 4, altL = false; const BTN = ['A', 'B', 'X', 'Y', 'L1', 'R1']; const tap = (t, btn, hold) => { emit({ t: 'button', btn, pressed: true }); rel.push([t + hold, () => emit({ t: 'button', btn, pressed: false })]); };
    const own = js ? new Function('g', js) : null, G = { emit, tap: (b, h = 0.08) => tap(M.F / 60, b, h), hud, rnd, scene, dev, bodies, mem: {}, after: (sec, f) => rel.push([M.F / 60 + sec, f]) };
    function play(t) {
      for (let i = rel.length - 1; i >= 0; i--) if (rel[i][0] <= t) { const r = rel.splice(i, 1)[0]; r[1](); }
      if (own) { G.t = t; if (own(G) !== 'mash') return; }
      if (bot === 'alt') { if (t >= altAt) { if (rnd() > 0.1) altL = !altL; emit({ t: 'dpad', dir: altL ? 'left' : 'right', pressed: true }); if (/DIP/i.test(String(hud().banner || '') + String(hud().hint || ''))) emit({ t: 'dpad', dir: 'up', pressed: true }); altAt = t + 0.2; } return; }
      if (t >= nStick) { const r = rnd(), a = r < 0.45 ? -Math.PI / 2 + (rnd() - 0.5) : rnd() * Math.PI * 2, m = r > 0.85 ? 0 : 0.6 + rnd() * 0.4; emit({ t: 'stick', side: 'L', x: Math.cos(a) * m, y: Math.sin(a) * m }); nStick = t + 0.4 + rnd() * 1.4; }
      if (t >= nTrig) { const side = rnd() < 0.7 ? 'R' : 'L'; tr[side] = tr[side] ? 0 : 1; emit({ t: 'trigger', side, value: tr[side] }); nTrig = t + 0.5 + rnd() * 1.6; }
      if (t >= nBtn) { tap(t, BTN[Math.floor(rnd() * (rnd() < 0.75 ? 4 : 6))], rnd() < 0.55 ? 0.08 : 0.25 + rnd() * 0.7); nBtn = t + 0.25 + rnd() * 0.9; }
      if (t >= nR) { const a = rnd() * Math.PI * 2; emit({ t: 'stick', side: 'R', x: Math.cos(a), y: Math.sin(a) }); rel.push([t + 0.12, () => emit({ t: 'stick', side: 'R', x: 0, y: 0 })]); nR = t + 1 + rnd() * 2.5; }
      if (t >= nDpad) { const dir = ['up', 'down', 'left', 'right'][Math.floor(rnd() * 4)]; emit({ t: 'dpad', dir, pressed: true }); rel.push([t + 0.1, () => emit({ t: 'dpad', dir, pressed: false })]); nDpad = t + 1.5 + rnd() * 3; }
    }
    scan();
  }, { want: E.AW_WANT || '', per: Number(E.AW_PER ?? 1), npic: Number(E.AW_PICS ?? 8), every: Number(E.AW_EVERY ?? 5), bot: E.AW_BOT || 'mash', seed: Number(E.AW_SEED ?? 1), log: E.AW_LOG === '1', dist: Number(E.AW_DIST ?? 3.4), js: E.AW_JS ? fs.readFileSync(E.AW_JS, 'utf8') : '', at });
  const T = Date.now(); for (let n = 0; n < FRAMES; n += 60) { await runFrames(60); if (await ev(() => window.__phase === 'ended' || window.__phase === 'error')) { say('the run ended at frame ' + n + ' ' + JSON.stringify(await ev(() => [window.__phase, window.__err]))); break; } }
  const d = await ev(() => { const M = window.__aw; M.on = false; return { frames: M.F, err: M.err, starts: M.starts, films: M.films.map((f) => ({ ...f, b: undefined })) }; });
  const dir = path.join(OUT, `film-${MODE}-${TAG}`); fs.mkdirSync(dir, { recursive: true });
  d.films.forEach((f, i) => { f.pics = f.pics.map((p, k) => { const n = `${String(i).padStart(2, '0')}-${f.clip}-${k}.jpg`; fs.writeFileSync(path.join(dir, n), Buffer.from(p.split(',')[1], 'base64')); return n; }); });
  fs.writeFileSync(path.join(OUT, `film-${MODE}-${TAG}.json`), JSON.stringify(d));
  const count = {}; for (const [, who, c] of d.starts) { const k = (who === 'hero' ? 'hero ' : 'other ') + c; count[k] = (count[k] || 0) + 1; }
  say(`${d.frames} frames in ${((Date.now() - T) / 1000).toFixed(0)} s; films ${d.films.map((f) => `${f.clip}@${f.f0} ${f.who} ${f.pics.length}`).join(', ')}; err ${d.err ?? '-'}\n` + Object.entries(count).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', '));
  result.aw = { frames: d.frames };
}
