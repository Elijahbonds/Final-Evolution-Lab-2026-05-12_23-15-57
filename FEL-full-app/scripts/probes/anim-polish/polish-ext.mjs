// lane/anim-polish: THE POLISH SCENARIO — one scripted 1v1 sequence on the hoops-gap rig (drive.mjs `ext`), the same inputs on the same
// frames every run, so a run with the polish knobs at 0 and one at 1 play the same game (the parity proof says so) and their numbers and
// pictures line up frame for frame.
//   node scripts/probes/hoops-gap/drive.mjs onevone ext <outDir>   with EXT=scripts/probes/anim-polish/polish-ext.mjs
//   env: FEEL (the knobs), STRIPS=1 (evidence frames, needs a drawn run), AP_SEGS=a,b,... (a subset of the segments)
// What it records, every drawn frame (an onAfterRender observer inserted first: the pose as drawn, before the polish layer puts its
// bones back): the segment, both bodies' root, feet, hands, forearms, head and the head's forward (the layer's seam), the ball and who
// holds it, the hero's tree state, the polish layer's own cost (wall clock). The numbers are made by analyze.mjs.
// Segments (offence, then defence): dribble (standing), jog, stopJog, sprint, stopSprint, cut, crossJog, crossStand, jumper, layup,
// defStand, defSlide, defBack.
import fs from 'node:fs';
import path from 'node:path';

export default async function ({ ev, runFrames, saveStrip, say, result, OUT }) {
  const SEGS = (process.env.AP_SEGS || 'dribble,jog,stopJog,sprint,stopSprint,cut,crossJog,crossStand,jumper,layup,defStand,defSlide,defBack').split(',');
  const STRIPS = process.env.STRIPS === '1';
  // AP_DRAWSTRIPS=1 (a drawn run): draw ONLY the strips' frames — every other frame's WebGL draws are no-ops (the game, the clips and the
  // layers run as drawn; the recorder reads transforms), which is most of a SwiftShader frame's wall time. The render watchdog's 64×64
  // luma read is answered lit, as drive.mjs's WD_OFF does, so an undrawn frame is never judged black.
  if (process.env.AP_DRAWSTRIPS === '1') await ev(() => {
    window.__apNoDraw = true;
    for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) { if (!C) continue; for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements', 'multiDrawElements', 'multiDrawArrays', 'clear', 'blitFramebuffer', 'generateMipmap']) { const f = C.prototype[k]; if (typeof f === 'function' && !f.__ap) { const g = function (...a) { if (window.__apNoDraw) return undefined; return f.apply(this, a); }; g.__ap = true; C.prototype[k] = g; } } }
    const gid = CanvasRenderingContext2D.prototype.getImageData; CanvasRenderingContext2D.prototype.getImageData = function (x, y, w, h, ...rest) { const d = gid.call(this, x, y, w, h, ...rest); if (w === 64 && h === 64) d.data.fill(128); return d; };
  });
  // ── the in-page recorder ──
  const ok = await ev((strips) => {
    const dev = window.__FEL_DEV__; const scene = dev.scene; const HG = window.__hg; const S = () => scene.metadata.onevone;
    const V3 = scene.activeCamera.position.constructor;
    const topOf = (n) => { while (n && n.parent) n = n.parent; return n; };
    const clean = (n) => String(n).replace(/^mixamorig:?/, '').replace(/(_c\d+)+$/, '').replace(/_p\d+$/, '');
    const skelOf = (root) => scene.skeletons.find((s) => s.bones.length && s.bones.some((b) => { const t = b.getTransformNode(); return t && t.isDescendantOf(root); }));
    const bodyOf = (id, root) => { const sk = skelOf(root); const by = new Map(); for (const b of sk.bones) { const t = b.getTransformNode(); if (t) by.set(clean(t.name), t); } return { id, root, sk, set: new Set(by.values()), n: ['LeftFoot', 'RightFoot', 'LeftHand', 'RightHand', 'LeftForeArm', 'RightForeArm', 'Head', 'Hips'].map((k) => by.get(k)) }; };
    const B = [bodyOf('me', topOf(dev.hero())), bodyOf('foe', topOf(S().foeRoot))];
    const pol = scene.metadata.animPolish || {};
    if (scene.metadata.animPolishClock && window.__realNow) scene.metadata.animPolishClock(window.__realNow);
    const ball = () => scene.getMeshByName('ball');
    const AP = window.__ap = { tag: '', rows: [], strip: null, strips: {}, msPrev: 0 };
    const hv = new V3(0, 0, 0);
    const holder = () => { const bl = ball(); if (!bl || !bl.parent) return -1; for (let n = bl.parent, i = 0; n && i < 8; n = n.parent, i++) for (let k = 0; k < B.length; k++) if (B[k].set.has(n) || B[k].root === n) return k; return -1; };
    const r4 = (x) => Math.round(x * 1e4) / 1e4;
    scene.onAfterRenderObservable.add(() => {
      if (!AP.tag) return;
      const row = { f: window.__frameNo || 0, tag: AP.tag, b: [] };
      for (const b of B) {
        const r = b.root.getAbsolutePosition(); const m = b.root.getWorldMatrix().m;
        const pts = b.n.map((t) => { if (!t) return null; const p = t.getAbsolutePosition(); return [r4(p.x), r4(p.y), r4(p.z)]; });
        const h = pol[b.id] && pol[b.id].headForward(hv) ? [r4(hv.x), r4(hv.y), r4(hv.z)] : null;
        const dbg = pol[b.id] ? pol[b.id].debug : null;
        row.b.push({ r: [r4(r.x), r4(r.y), r4(r.z), r4(Math.atan2(m[8], m[10]))], p: pts, hf: h, feet: dbg ? dbg.feet.join('') : '', hands: dbg ? dbg.hands.map((x) => Math.round(x * 100) / 100) : null, look: dbg ? dbg.lookDeg.map((x) => Math.round(x * 10) / 10) : null });
      }
      const bl = ball(); if (bl) { const p = bl.getAbsolutePosition(); row.ball = [r4(p.x), r4(p.y), r4(p.z)]; } row.hold = holder();
      try { const s = S(); row.poss = s.possession(); row.st = s.animState().me + (s.animState().meHeld ? '+' + s.animState().meHeld : ''); const c = s.carry(); row.carry = c.active ? c.hand : ''; } catch (e) { /* the seam */ }
      let ms = 0; for (const k of Object.keys(pol)) ms += pol[k].debug.ms; row.ms = Math.round((ms - AP.msPrev) * 1000) / 1000; AP.msPrev = ms;
      if (AP.rows.length < 20000) AP.rows.push(row);
      // the evidence strip: every k-th frame, the canvas and where each body's hips are on it
      if (strips && AP.strip && (AP.strip.c++ % AP.strip.every) === 0 && AP.strip.out.length < AP.strip.n) {
        const tm = scene.getTransformMatrix(); const cv = scene.getEngine().getRenderingCanvas();
        const at = B.map((b) => { const hp = b.n[7].getAbsolutePosition(); const v = V3.TransformCoordinates(hp, tm); return [r4((v.x + 1) / 2 * cv.width), r4((1 - v.y) / 2 * cv.height)]; });
        try { AP.strip.out.push({ f: row.f, url: cv.toDataURL('image/jpeg', 0.85), at, w: cv.width, h: cv.height }); } catch (e) { /* */ }
        if (AP.strip.out.length >= AP.strip.n) { AP.strips[AP.strip.name] = AP.strip.out; AP.strip = null; if (window.__apNoDraw === false) window.__apNoDraw = true; }
      }
    }, undefined, true);
    return B.map((b) => b.id + ':' + b.n.filter(Boolean).length).join(',') + ' polish:' + Object.keys(pol).join('/');
  }, STRIPS);
  say('polish recorder: ' + ok);
  const tag = (t) => ev((x) => { window.__ap.tag = x; }, t);
  const strip = (name, n = 16, every = 3) => (STRIPS ? ev(([a, b, c]) => { window.__ap.strip = { name: a, n: b, every: c, c: 0, out: [] }; if (window.__apNoDraw === true) window.__apNoDraw = false; }, [name, n, every]) : null);
  const S = (fn) => ev((f) => { const s = window.__FEL_DEV__.scene.metadata.onevone; return s[f](); }, fn);
  const F = (n) => runFrames(n);
  const steerAcross = (mag) => ev((m) => { const h = window.__hg; const me = window.__FEL_DEV__.hero(); let r = me; while (r.parent) r = r.parent; const p = r.getAbsolutePosition(); const tx = 0 - p.x, tz = -0.6 - p.z; const sgn = (-tz) * (p.x >= 0 ? -1 : 1) >= 0 ? 1 : -1; h.steer(-tz * sgn, tx * sgn, m); return [p.x, p.z]; }, mag);
  const steerRim = (mag, side = 0) => ev(([m, sd]) => { const h = window.__hg; const me = window.__FEL_DEV__.hero(); let r = me; while (r.parent) r = r.parent; const p = r.getAbsolutePosition(); let tx = 0 - p.x, tz = -0.6 - p.z; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; h.steer(tx - tz * sd, tz + tx * sd, m); return Math.hypot(0 - p.x, -0.6 - p.z); }, [mag, side]);
  const T = (name, arg) => ev(([n, a]) => window.__awaitFrames(window.__hg.test[n](a)), [name, arg]);
  const idle = async () => { await ev(() => { const h = window.__hg; h.stick(0, 0); h.turbo(false); h.release('X'); }); };
  const seg = { };
  seg.dribble = async () => { await S('offense'); await F(40); await tag('dribble'); await F(120); };
  seg.jog = async () => { await S('offense'); await F(40); await tag('jog'); await steerAcross(0.7); await F(100); };
  seg.stopJog = async () => { await tag('stopJog'); await idle(); await F(60); };
  seg.sprint = async () => { await S('offense'); await F(40); await tag('sprint'); await ev(() => window.__hg.turbo(true)); await steerAcross(1); if (process.env.AP_SPRINT_STRIP === '1') { await F(40); await strip('sprint', 14, 3); await F(40); } else await F(80); };   // owner-picks-1208: AP_SPRINT_STRIP=1, a strip at full sprint (the same frames)
  seg.stopSprint = async () => { await tag('stopSprint'); await strip('stop', 14, 3); await idle(); await F(70); };
  seg.cut = async () => { await S('offense'); await F(40); await ev(() => window.__hg.turbo(true)); await steerAcross(1); await F(45); await tag('cut'); await strip('cut', 14, 3); await steerRim(1, 0.3); await F(55); await idle(); await F(20); };
  seg.crossJog = async () => { await S('offense'); await F(40); await steerRim(0.7); await F(30); await tag('crossJog'); await strip('crossover', 16, 3); await ev(() => window.__hg.flick('right')); await F(50); await ev(() => window.__hg.flick('left')); await F(50); await idle(); await F(10); };
  seg.crossStand = async () => { await S('offense'); await F(60); await tag('crossStand'); await ev(() => window.__hg.flick('left')); await F(60); };
  seg.jumper = async () => { await S('offense'); await F(60); await tag('jumper'); await strip('jumper', 14, 3); await T('shot'); await F(40); };
  seg.layup = async () => {
    await S('offense'); await F(60); await tag('layup'); await ev(() => window.__hg.turbo(true));
    let d = 9; for (let k = 0; k < 120 && d > 2.3; k++) { d = await steerRim(1); await F(2); }
    await strip('layup', 16, 3); await ev(() => window.__hg.press('X')); await F(16); await ev(() => window.__hg.release('X')); await idle(); await F(110);
  };
  seg.defStand = async () => { await S('defend'); await F(30); await tag('defStand'); await strip('defense', 14, 4); await F(110); };
  seg.defSlide = async () => { await S('defend'); await F(30); await tag('defSlide'); await T('defmove', { dir: 'side', turbo: true, sec: 1.2 }); await F(20); };
  seg.defBack = async () => { await S('defend'); await F(30); await tag('defBack'); await T('defmove', { dir: 'back', turbo: false, sec: 1.2 }); await F(20); };
  await ev(() => window.__hg.start());
  for (const name of SEGS) { if (!seg[name]) { say('no segment ' + name); continue; } await seg[name](); await tag(''); await idle(); await F(10); say('segment ' + name + ' done'); }
  await ev(() => window.__hg.stop());
  const an = await ev((o) => window.__hg.analyse(o), { popFrames: true, popList: true });
  result.analysis = an; result.ap = await ev(() => window.__ap.rows);
  if (STRIPS) {
    const names = await ev(() => Object.keys(window.__ap.strips));
    const dir = path.join(OUT, 'ap-strips', process.env.TAG || 'run'); fs.mkdirSync(dir, { recursive: true });
    const meta = {};
    for (const nm of names) {
      const fr = await ev((n) => window.__ap.strips[n], nm); meta[nm] = fr.map((x) => ({ f: x.f, at: x.at, w: x.w, h: x.h }));
      fr.forEach((x, i) => fs.writeFileSync(path.join(dir, `${nm}-${String(i).padStart(2, '0')}.jpg`), Buffer.from(x.url.split(',')[1], 'base64')));
    }
    fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta));
  }
  void saveStrip;
}
