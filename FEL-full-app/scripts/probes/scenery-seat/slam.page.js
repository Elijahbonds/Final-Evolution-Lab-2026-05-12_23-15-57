// dunk-row (2026-12-24): the slam's close shot in the Dunk, one frame kept still and drawn several ways. ../grade-rig/drive.mjs, SLAM=1: the
// page draws for real while it loads and in every shadow pass, and otherwise only counts. At each close shot's 4th frame (the first six; <n>-…):
//   after / again      the frame as shipped, twice (the control)
//   before             with the ink line back on the onlookers nearer than the 14 m rule (the 8052d67f picture)
//   full               every still shadow re-drawn from nothing (against the bake the late props joined on their own)
// and at the first frame with three bursts and 12 particles or more: fxAll, and fxLess without the newest burst (what perf.dunkPhoneFxCap gives up).
(() => {
  const scene = window.__FEL_DEV__.scene, e = scene.getEngine(), out = window.__slam = { jpg: {}, frames: {} };
  const hooked = new WeakSet(); let run = 0, close = 0, order = [];
  const hook = () => { for (const l of scene.lights) { const g = l.getShadowGenerator && l.getShadowGenerator(), m = g && g.getShadowMap && g.getShadowMap(); if (m && !hooked.has(m)) { hooked.add(m); let was; m.onBeforeRenderObservable.add(() => { was = window.__draw; window.__draw = true; }, undefined, true); m.onAfterRenderObservable.add(() => { window.__draw = was; }); } } };
  const diff = (a, b) => { let n = 0, max = 0; for (let i = 0; i < a.px.length; i += 4) { const d = Math.max(Math.abs(a.px[i] - b.px[i]), Math.abs(a.px[i + 1] - b.px[i + 1]), Math.abs(a.px[i + 2] - b.px[i + 2])); if (d) { n++; if (d > max) max = d; } } return { px: n, max }; };
  const still = (f) => { const obs = scene.onBeforeRenderObservable, kept = obs._observers, anim = scene.animationsEnabled, sp = scene.particleSystems.map((p) => [p, p.updateSpeed]);
    obs._observers = []; scene.animationsEnabled = false; for (const [p] of sp) p.updateSpeed = 0; window.__draw = true;
    const c = e.getRenderingCanvas(), grab = (name) => { let d = 0; for (let i = 0; i < 2; i++) { const d0 = e._drawCalls.current; e.beginFrame(); scene.render(); e.endFrame(); d = e._drawCalls.current - d0; } const k = document.createElement('canvas'); k.width = c.width; k.height = c.height; const g = k.getContext('2d'); g.drawImage(c, 0, 0); if (name) out.jpg[name] = k.toDataURL('image/jpeg', 0.92); return { px: (g.getImageData.length, Object.getPrototypeOf(g).getImageData.call(g, 0, 0, k.width, k.height).data), draws: d }; };
    try { f(grab); } catch (x) { out.error = String(x && x.stack || x).slice(0, 400); } finally { obs._observers = kept; scene.animationsEnabled = anim; for (const [p, v] of sp) p.updateSpeed = v; window.__draw = false; } };
  const crowd = () => scene.metadata.felCrowdLod ? scene.metadata.felCrowdLod.bodies : [];
  hook(); window.__draw = false;
  scene.onAfterRenderObservable.add(() => { hook(); window.__slamF = window.__frameNo; });
  let busy = false;
  const tick = () => {
    if (busy) return; busy = true;
    try {
      const live = scene.particleSystems.reduce((n, p) => n + p.getActiveCount(), 0);
      for (const p of scene.particleSystems) if (/^fx_(confetti|sparks|glitch)/.test(p.name)) { const n = p.getActiveCount(); if (n && !order.includes(p)) order.push(p); if (!n) order = order.filter((q) => q !== p); }
      if (live >= 12 && scene.particleSystems.filter((p) => p.getActiveCount()).length >= 3 && order.length > 1 && !out.frames.fx) { out.frames.fx = [window.__frameNo, live, scene.particleSystems.filter((p) => p.getActiveCount()).map((p) => `${p.name}:${p.getActiveCount()}`)];
        still((grab) => { grab(); grab('fxAll'); const last = order[order.length - 1], ps = scene.particleSystems, i = ps.indexOf(last); out.frames.fxLast = last && last.name; if (i >= 0) ps.splice(i, 1); grab('fxLess'); if (i >= 0) ps.splice(i, 0, last); }); }
      const cam = scene.activeCamera.globalPosition, near = crowd().map((b) => { const p = b.root.getAbsolutePosition(); return Math.hypot(p.x - cam.x, p.y - cam.y, p.z - cam.z); });
      const shot = near.length && Math.min(...near) < 14 && Math.max(...near) < 32 && Math.max(...near) > 28 && scene.getActiveMeshes().length >= 62;
      run = shot ? run + 1 : 0;
      if (run === 4 && ++close <= 6) still((grab) => {
        grab(); const a = grab(`${close}-after`), b = grab(), lines = crowd().filter((x) => !x.far).flatMap((x) => x.meshes.filter((m) => !m.isDisposed() && x.ink.get(m)));
        for (const m of lines) m.renderOutline = true; const c = grab(`${close}-before`); for (const m of lines) m.renderOutline = false;
        grab(); const st = scene.metadata.felShadowCache, s0 = st.stats(), d = grab(); st.invalidate('probe'); const f = grab(`${close}-full`);
        out.frames[`close${close}`] = { banner: (() => { try { return window.__FEL_QA__.rawHud().banner; } catch { return ''; } })(), f: window.__frameNo, near: near.map((x) => +x.toFixed(1)), lines: lines.length, adds: s0.adds, bakes: [s0.bakes, st.stats().bakes], draws: { after: a.draws, before: c.draws }, control: diff(a, b), beforeAfter: diff(a, c), joinedVsFull: diff(d, f) };
      });
    } finally { busy = false; }
  };
  let queued = false; e.onEndFrameObservable.add(() => { if (busy || queued) return; queued = true; queueMicrotask(() => { queued = false; tick(); }); });
})()
