// play-fixes (2026-12-23): the phone row over a WHOLE played game. Evaluated by ../grade-rig/drive.mjs (WATCH=1) once the page is on the
// virtual clock; `(…)(row, bodyGroups)`: the mode's mobileBudget.json row and lib/babylon/core/skinnedBodies' own count.
// It reads what _perf-sweep.mts reads, on every rendered frame from the START press to the end card:
//   draws     the engine's counter from beginFrame to endFrame (one frame, however many ticks the page saw), and the shadow map's share
//   meshes    the active meshes;  people  the skinned bodies as the row counts them (a person, not a skeleton object);  parts  live particles
// The grade rig's own `worst` steps the draw counter between two page ticks instead, so a tick that saw two frames read both.
// Kept: the worst of each, how many frames were over the row, the spans they came in, and for the worst frames what was in them.
(row, bodyGroups) => {
  const dev = window.__FEL_DEV__, scene = dev.scene, engine = scene.getEngine();
  const W = window.__watch = { row, on: false, from: 0, frames: 0, worst: {}, over: {}, spans: [], tops: {}, bakes: [], multi: 0, renders: 0, head: [], back: {} };
  const hooked = new WeakSet(); let d0 = 0, sd = 0, od = 0, n = 0, bakes = -1, adds = 0, began = false;
  const hook = (rt, sh) => { if (!rt || hooked.has(rt)) return; hooked.add(rt); let a = 0;
    rt.onBeforeRenderObservable.add(() => { a = engine._drawCalls.current; }); rt.onAfterRenderObservable.add(() => { const d = engine._drawCalls.current - a; if (sh) sd += d; else od += d; }); };
  const scan = () => { for (const l of scene.lights) { const g = l.getShadowGenerator && l.getShadowGenerator(); if (g && g.getShadowMap) hook(g.getShadowMap(), true); } for (const rt of scene.customRenderTargets) hook(rt, false); };
  const stem = (s) => String(s).replace(/[ _.#-]*\d+$/, '');
  const group = () => { const act = scene.getActiveMeshes(), c = {}; for (let i = 0; i < act.length; i++) { const k = stem(act.data[i].name); c[k] = (c[k] || 0) + 1; } return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 90).map(([k, v]) => (v > 1 ? `${k} x${v}` : k)); };
  const systems = () => scene.particleSystems.filter((p) => p.getActiveCount && p.getActiveCount() > 0).map((p) => `${p.name}:${p.getActiveCount()}`);
  const hud = () => { try { const h = window.__FEL_QA__ && window.__FEL_QA__.rawHud ? window.__FEL_QA__.rawHud() : {}; const o = {}; for (const k of ['banner', 'hint', 'drive', 'down', 'round', 'phase', 'title', 'event', 'time', 'board']) if (h[k] !== undefined && h[k] !== '' && h[k] !== null) o[k] = String(typeof h[k] === 'object' ? JSON.stringify(h[k]) : h[k]).slice(0, 80); return o; } catch { return {}; } };
  const cache = () => { const sc = scene.metadata && scene.metadata.felShadowCache; return sc ? sc.stats() : null; };
  // scenery-seat (2026-12-24): whose draws a frame's are, by mesh (the camera's pass; the outline passes count with their mesh)
  let per = {}; const wrap = (P) => { const r0 = P.render; P.render = function (...a) { const b = engine._drawCalls.current, out = r0.apply(this, a), d = engine._drawCalls.current - b;
    if (d) { const m = this._renderingMesh || this._mesh, k = m.name + (this._felPart ? `/${this._felPart.name}` : ''); per[k] = (per[k] || 0) + d; } return out; }; };
  { const m0 = scene.meshes.find((m) => m.subMeshes && m.subMeshes.length); if (m0) wrap(Object.getPrototypeOf(m0.subMeshes[0])); }
  const crowd = () => { const l = scene.metadata && scene.metadata.felCrowdLod, e = scene.activeCamera && scene.activeCamera.globalPosition; return l && e ? l.bodies.map((b) => `${b.root.name} ${Math.hypot(...['x', 'y', 'z'].map((k) => b.root.getAbsolutePosition()[k] - e[k])).toFixed(1)}m ${b.far ? 'far' : 'near'} ink ${b.meshes.filter((m) => m.renderOutline).length}`) : []; };
  const whose = () => Object.entries(per).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}`);
  let renders = 0, people = 0, peopleNames = [], span = null;
  scene.onAfterRenderObservable.add(() => { renders++; });
  engine.onBeginFrameObservable.add(() => { d0 = engine._drawCalls.current; sd = 0; od = 0; renders = 0; per = {}; began = true; scan(); });
  engine.onEndFrameObservable.add(() => {
    if (!W.on || !began) return; began = false;
    n++; W.frames = n; const f = window.__frameNo; if (!W.from) W.from = f;
    if (renders > 1) W.multi++; if (renders === 0) return; W.renders++;
    const act = scene.getActiveMeshes(); let parts = 0; for (const p of scene.particleSystems) parts += p.getActiveCount ? p.getActiveCount() : 0;
    if (n % 6 === 1) { const g = bodyGroups(scene); people = g.length; if (people > (W.worst.skinnedBodies || 0)) peopleNames = g.map((x) => x[0].name); }
    const now = { drawCalls: engine._drawCalls.current - d0, activeMeshes: act.length, skinnedBodies: people, particles: parts };
    const st = cache(); let baked = '';
    if (st) { if (bakes >= 0 && st.bakes > bakes) { baked = `${st.lastReason}:${st.lastWho || ''}`; if (W.bakes.length < 60) W.bakes.push({ f, why: baked, draws: now.drawCalls, shadow: sd }); } bakes = st.bakes; if ((st.adds || 0) > adds) { adds = st.adds; W.bakes.push({ f, why: `joined:${st.lastWho || ''}`, draws: now.drawCalls, shadow: sd }); } }
    const set = scene.__felPlaySet || scene.__felFieldSet || scene.__felFootballSet || (scene.metadata && scene.metadata.felFieldSet);   // the merged set: how often a part of it stood down, and for what
    if (set && n % 5 === 0) for (const y of set.stats().why) if (!/:on$/.test(y)) { const k = y.replace(/_\d+:\d+:/, ' '); if (Object.keys(W.back).length < 40 || W.back[k]) W.back[k] = (W.back[k] || 0) + 1; }
    // the first frames one by one: the READY card, the START press and the first shadow bake
    if (n <= 60) W.head.push([f, now.drawCalls, sd, renders, act.length, window.__phase || '', baked]);
    const over = Object.keys(now).filter((k) => row && now[k] > row[k]);
    for (const k of over) W.over[k] = (W.over[k] || 0) + 1;
    // a span: one unbroken stretch over the row on draws or meshes
    if (over.includes('drawCalls') || over.includes('activeMeshes')) { if (!span) { span = { f, to: f, draws: 0, meshes: 0, shadow: 0 }; if (W.spans.length < 80) W.spans.push(span); } span.to = f; if (now.drawCalls > span.draws) { span.draws = now.drawCalls; span.shadow = sd; } span.meshes = Math.max(span.meshes, now.activeMeshes); } else span = null;
    for (const k of Object.keys(now)) if (now[k] > (W.worst[k] || 0)) { W.worst[k] = now[k];
      W.tops[k] = { f, ...now, shadow: sd, rt: od, renders, baked, cache: st ? `${st.state} statics ${st.statics} moving ${st.moving}` : 'none', hud: hud(), groups: group(), systems: systems(), people: peopleNames.slice(), whose: k === 'drawCalls' ? whose() : undefined, casts: k === 'drawCalls' && scene.metadata && scene.metadata.felShadowCache ? scene.metadata.felShadowCache.movingByName() : undefined, crowd: k === 'drawCalls' ? crowd() : undefined, bm: k === 'drawCalls' && scene.__felBodyMerge && scene.__felBodyMerge.stats ? JSON.stringify(scene.__felBodyMerge.stats()).slice(0, 300) : undefined }; }
    // the worst frame that baked nothing: what play itself costs
    if (!baked && now.drawCalls > (W.worst.noBake || 0)) { W.worst.noBake = now.drawCalls; W.tops.noBake = { f, ...now, shadow: sd, rt: od, renders, hud: hud(), groups: group(), whose: whose(), crowd: crowd() }; }
  });
  return 'ok';
}
