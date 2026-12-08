// lane/game-shots: THE SHOTS SCENARIO — scripted 1v1 shots on the hoops-gap rig (drive.mjs `ext`), the same inputs on the same frames
// every run, so a run with the lane's knobs at 0 ("before") and one at their defaults ("after") line up segment for segment.
//   node scripts/probes/hoops-gap/drive.mjs onevone ext <outDir>   with EXT=scripts/probes/game-shots/shots-ext.mjs
//   env: FEEL (the knobs), STRIPS=1 (evidence frames: a drawn run), SG_SEGS=a,b,... (a subset), QS=dummy=1 (the rival stands off: open)
// Records, every frame of a segment: the hero's key bones as drawn (an onAfterRender observer inserted first: before the polish layer
// puts its bones back) as the largest one-frame turn of any of them and their sum (deg), the hero's tree state, the HUD's green; and
// keeps the game log. analyze.mjs turns it into the pose jump at each shot clip's start.
// Segments: runner, floater, fadeaway, stepback, layupWing, layupMiddle, jumper (contested, or open under QS=dummy=1).
import fs from 'node:fs';
import path from 'node:path';

export default async function ({ ev, runFrames, say, result, OUT }) {
  const SEGS = (process.env.SG_SEGS || 'runner,floater,fadeaway,stepback,layupWing,layupMiddle,jumper').split(',');
  const STRIPS = process.env.STRIPS === '1';
  if (process.env.SG_DRAWSTRIPS === '1') await ev(() => {   // draw only the strips' frames (anim-polish's AP_DRAWSTRIPS)
    window.__sgNoDraw = true;
    for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) { if (!C) continue; for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements', 'multiDrawElements', 'multiDrawArrays', 'clear', 'blitFramebuffer', 'generateMipmap']) { const f = C.prototype[k]; if (typeof f === 'function' && !f.__sg) { const g = function (...a) { if (window.__sgNoDraw) return undefined; return f.apply(this, a); }; g.__sg = true; C.prototype[k] = g; } } }
    const gid = CanvasRenderingContext2D.prototype.getImageData; CanvasRenderingContext2D.prototype.getImageData = function (x, y, w, h, ...rest) { const d = gid.call(this, x, y, w, h, ...rest); if (w === 64 && h === 64) d.data.fill(128); return d; };
  });
  const ok = await ev((strips) => {
    const dev = window.__FEL_DEV__; const scene = dev.scene; const S = () => scene.metadata.onevone;
    const V3 = scene.activeCamera.position.constructor;
    const topOf = (n) => { while (n && n.parent) n = n.parent; return n; };
    const clean = (n) => String(n).replace(/^mixamorig:?/, '').replace(/(_c\d+)+$/, '').replace(/_p\d+$/, '');
    const root = topOf(dev.hero());
    const sk = scene.skeletons.find((s) => s.bones.length && s.bones.some((b) => { const t = b.getTransformNode(); return t && t.isDescendantOf(root); }));
    const by = new Map(); for (const b of sk.bones) { const t = b.getTransformNode(); if (t) by.set(clean(t.name), t); }
    const NAMES = ['Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg'];
    const nodes = NAMES.map((n) => by.get(n)).filter(Boolean);
    const hips = by.get('Hips');
    const SG = window.__sg = { tag: '', rows: [], strip: null, strips: {}, prev: null };
    const ang = (a, b) => { const d = Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3])); return 2 * Math.acos(d) * 180 / Math.PI; };
    const r3 = (x) => Math.round(x * 1000) / 1000;
    scene.onAfterRenderObservable.add(() => {
      const q = nodes.map((t) => { const r = t.rotationQuaternion; return r ? [r.x, r.y, r.z, r.w] : [0, 0, 0, 1]; });
      const prev = SG.prev; SG.prev = q;
      if (!SG.tag) return;
      let mx = 0, sum = 0, arg = -1;
      if (prev) q.forEach((x, i) => { const a = ang(x, prev[i]); sum += a; if (a > mx) { mx = a; arg = i; } });
      const row = { f: window.__frameNo || 0, tag: SG.tag, mx: r3(mx), sum: r3(sum), bone: arg >= 0 ? NAMES[arg] : '' };
      try { const s = S(); row.st = s.animState().me + (s.animState().meHeld ? '+' + s.animState().meHeld : ''); } catch (e) { /* */ }
      const h = window.__hudNow || {}; row.green = h.shotMeterGreen || ''; row.t = +h.shotMeterT || 0;
      if (SG.rows.length < 30000) SG.rows.push(row);
      if (strips && SG.strip && (SG.strip.c++ % SG.strip.every) === 0 && SG.strip.out.length < SG.strip.n) {
        const tm = scene.getTransformMatrix(); const cv = scene.getEngine().getRenderingCanvas();
        const hp = hips.getAbsolutePosition(); const v = V3.TransformCoordinates(hp, tm);
        try { SG.strip.out.push({ f: row.f, url: cv.toDataURL('image/jpeg', 0.85), at: [[r3((v.x + 1) / 2 * cv.width), r3((1 - v.y) / 2 * cv.height)]], w: cv.width, h: cv.height }); } catch (e) { /* */ }
        if (SG.strip.out.length >= SG.strip.n) { SG.strips[SG.strip.name] = SG.strip.out; SG.strip = null; if (window.__sgNoDraw === false) window.__sgNoDraw = true; }
      }
    }, undefined, true);
    return nodes.length + ' bones';
  }, STRIPS);
  say('shots recorder: ' + ok);
  const tag = (t) => ev((x) => { window.__sg.tag = x; }, t);
  const strip = (name, n = 18, every = 3) => (STRIPS ? ev(([a, b, c]) => { window.__sg.strip = { name: a, n: b, every: c, c: 0, out: [] }; if (window.__sgNoDraw === true) window.__sgNoDraw = false; }, [name, n, every]) : null);
  const S = (fn) => ev((f) => { const s = window.__FEL_DEV__.scene.metadata.onevone; return s[f](); }, fn);
  const F = (n) => runFrames(n);
  const RIM = { x: 0, z: -0.6 };
  const pos = () => ev(() => { let r = window.__FEL_DEV__.hero(); while (r.parent) r = r.parent; const p = r.getAbsolutePosition(); return { x: p.x, z: p.z }; });
  // steer toward a floor point (side: a share of sideways), returns the distance to the rim
  const steerTo = (tx, tz, mag) => ev(([x, z, m]) => { const h = window.__hg; let r = window.__FEL_DEV__.hero(); while (r.parent) r = r.parent; const p = r.getAbsolutePosition(); h.steer(x - p.x, z - p.z, m); return [Math.hypot(0 - p.x, -0.6 - p.z), Math.hypot(x - p.x, z - p.z)]; }, [tx, tz, mag]);
  const steerAway = (mag) => ev((m) => { const h = window.__hg; let r = window.__FEL_DEV__.hero(); while (r.parent) r = r.parent; const p = r.getAbsolutePosition(); h.steer(p.x - 0, p.z + 0.6, m); }, mag);
  const idle = () => ev(() => { const h = window.__hg; h.stick(0, 0); h.turbo(false); h.release('X'); });
  // press, hold to the green's centre (the HUD's), let go — the stick as it is
  const shootAtGreen = async (maxF = 80) => {
    await ev(() => window.__hg.press('X'));
    for (let k = 0; k < maxF; k++) { await F(1); const m = await ev(() => window.__hg.meterNow()); if (m.t > 0 && m.t >= m.c) break; }
    await ev(() => window.__hg.release('X'));
  };
  const driveIn = async (toM, turbo, side = 0) => {   // drive at the rim (side: a sideways share) until the rim is toM away
    if (turbo) await ev(() => window.__hg.turbo(true));
    let d = 99; for (let k = 0; k < 240 && d > toM; k++) { const p = await pos(); const tx = RIM.x - p.x, tz = RIM.z - p.z, L = Math.hypot(tx, tz) || 1; d = (await steerTo(p.x + tx / L - (tz / L) * side, p.z + tz / L + (tx / L) * side, 1))[0]; await F(1); }
    return d;
  };
  const seg = {};
  seg.runner = async () => { await S('offense'); await F(50); await tag('runner'); await driveIn(4.4, true); await strip('runner'); await shootAtGreen(); await idle(); await F(70); };
  seg.floater = async () => { await S('offense'); await F(50); await tag('floater'); await driveIn(3.2, false); await strip('floater'); await shootAtGreen(); await idle(); await F(70); };
  seg.fadeaway = async () => {
    await S('offense'); await F(50); await tag('fadeaway');
    await driveIn(4.8, false); await idle(); await F(45);   // set up and let him close
    await steerAway(1); await F(2); await strip('fadeaway'); await shootAtGreen(); await idle(); await F(70);
  };
  seg.stepback = async () => {
    await S('offense'); await F(50); await tag('stepback'); await driveIn(5.6, false);
    await strip('stepback'); await ev(() => window.__hg.flick('down')); await F(10); await shootAtGreen(); await idle(); await F(70);
  };
  seg.layupWing = async () => {
    await S('offense'); await F(40); await tag('layupWing');
    for (let k = 0; k < 70; k++) { await steerTo(-3.4, 2.4, 1); await F(1); }   // out to the wing
    await driveIn(2.6, false); await strip('layupWing'); await shootAtGreen(60); await idle(); await F(80);
  };
  seg.layupMiddle = async () => { await S('offense'); await F(40); await tag('layupMiddle'); await driveIn(2.4, false); await strip('layupMiddle'); await shootAtGreen(60); await idle(); await F(80); };
  seg.jumper = async () => { await S('offense'); await F(70); await tag('jumper'); await strip('jumper', 16, 3); await shootAtGreen(); await idle(); await F(60); };
  await ev(() => window.__hg.start());
  for (const name of SEGS) { if (!seg[name]) { say('no segment ' + name); continue; } await seg[name](); await tag(''); await idle(); await F(10); say('segment ' + name + ' done'); }
  await ev(() => window.__hg.stop());
  result.sg = await ev(() => window.__sg.rows);
  result.log = await ev(() => window.__LOG);
  if (STRIPS) {
    const names = await ev(() => Object.keys(window.__sg.strips));
    const dir = path.join(OUT, 'sg-strips', process.env.TAG || 'run'); fs.mkdirSync(dir, { recursive: true });
    const meta = {};
    for (const nm of names) {
      const fr = await ev((n) => window.__sg.strips[n], nm); meta[nm] = fr.map((x) => ({ f: x.f, at: x.at, w: x.w, h: x.h }));
      fr.forEach((x, i) => fs.writeFileSync(path.join(dir, `${nm}-${String(i).padStart(2, '0')}.jpg`), Buffer.from(x.url.split(',')[1], 'base64')));
    }
    fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta));
  }
}
