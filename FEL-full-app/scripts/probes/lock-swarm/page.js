// The in-page half of film.mts, over _vclock-page.js (a frame is 1/60 s whatever the machine does): spawns the crowd, plays the pad, writes
// down where everyone stands every frame, takes the game camera's own picture, and times the frame.
(() => {
  const scene = window.__FEL_DEV__.scene, eng = scene.getEngine(), adv = () => scene.metadata.adventure, host = () => adv().host, real = window.__vc.realNow;
  const F = (window.__ls = { rows: [], shots: [], on: false, f: 0, script: [], tick: null, ms: [] });
  F.emit = (e) => (window.__bus || window.__FEL_DEV__.input).emit(e);
  const down = new Map(); let ev = [], hooked = null, t0 = 0;
  F.tap = (btn, n = 2) => { F.emit({ t: 'button', btn, pressed: true }); down.set(btn, F.f + n); };
  const cam = () => { const v = scene.activeCamera.getForwardRay(1).direction, l = Math.hypot(v.x, v.z) || 1; return { x: v.x / l, z: v.z / l }; };
  F.stick = (wx, wz) => { const c = cam(); F.emit({ t: 'stick', side: 'L', x: wx * c.z - wz * c.x, y: -(wx * c.x + wz * c.z) }); };
  F.raw = (x, y, side = 'L') => F.emit({ t: 'stick', side, x, y: -y });
  F.clear = () => { const h = host(); for (const a of [...h.world.actors.values()]) if (a.kind === 'monster') h.despawn(a.id); };
  /** foes: [kind, right m, ahead m] from where the player looks. */
  F.crowd = (foes, hold) => { const h = host(), p = h.player, y = p.facingYaw, D = window.__LS.MONSTERS; F.held = []; foes.forEach(([k, r, u], i) => { const d = D[k], camp = adv().spec?.camp; if (camp && !camp.some((c) => c.id === `${k}.${i}`)) camp.push({ id: `${k}.${i}`, type: k, pos: { x: 0, y: 0, z: 0 } }); /* the yard draws only its camp's ids */ const a = h.spawnMonster(d, `${k}.${i}`, { x: p.pos.x + Math.cos(y) * r + Math.sin(y) * u, y: d.hoverM > 0 ? d.hoverM : 0, z: p.pos.z - Math.sin(y) * r + Math.cos(y) * u }, { fly: d.hoverM > 0 }); if (hold) F.held.push(a); }); };
  const mon = () => [...host().world.actors.values()].filter((a) => a.kind === 'monster' && a.stats.hp.cur > 0);
  const inView = (a) => { const m = scene.getTransformMatrix().m, x = a.pos.x, y = a.pos.y + a.height * 0.5, z = a.pos.z, w = x * m[3] + y * m[7] + z * m[11] + m[15]; if (w <= 0) return false; return Math.abs(x * m[0] + y * m[4] + z * m[8] + m[12]) < w && Math.abs(x * m[1] + y * m[5] + z * m[9] + m[13]) < w; };
  scene.onBeforeRenderObservable.add(() => {}, -1, true);
  eng.onBeginFrameObservable.add(() => { t0 = real(); });
  scene.onAfterRenderObservable.add(() => {
    if (!F.on) return;
    const h = host(), p = h.player;
    F.ms.push(+(real() - t0).toFixed(2));
    F.rows.push({ f: F.f, me: [+p.pos.x.toFixed(2), +p.pos.z.toFixed(2)], yaw: +p.facingYaw.toFixed(2), hp: Math.round(p.stats.hp.cur), seen: inView(p) ? 1 : 0, lock: p.lock && p.lock.hard ? p.lock.actorId : null, lockSeen: p.lock && p.lock.hard && h.world.actors.get(p.lock.actorId) ? (inView(h.world.actors.get(p.lock.actorId)) ? 1 : 0) : null,
      cam: (() => { const c = cam(); return +Math.atan2(c.x, c.z).toFixed(3); })(), foes: mon().map((a) => [a.id, +a.pos.x.toFixed(2), +a.pos.z.toFixed(2), h.combat.telegraphOf(a.id)?.phase ?? 'none', inView(a) ? 1 : 0, h.combat.swarm?.memberOf(a.id)?.turn ? 'turn' : '']), ev: ev.splice(0) });
    if (F.every && F.f >= F.from && (F.f - F.from) % F.every === 0) F.shots.push(eng.getRenderingCanvas().toDataURL('image/jpeg', 0.8));
    F.f++;
    for (const [b, at] of down) if (F.f >= at) { F.emit({ t: 'button', btn: b, pressed: false }); down.delete(b); }
    for (const a of F.held || []) { a.stats.hp.cur = a.stats.hp.max; a.stunSec = Math.max(a.stunSec, 0.3); }
    if (F.tick) F.tick(F.f);
    if (F.f >= F.until) { F.on = false; F.done = true; }
  });
  F.run = (o) => { const h = host(); if (hooked !== h) { hooked = h; h.bus.on('damage', (e) => ev.push([e.sourceId, e.targetId, e.outcome, Math.round(e.amount)])); h.bus.on('ko', (e) => ev.push(['ko', e.actorId])); }
    ev = []; F.rows = []; F.shots = []; F.ms = []; F.f = 0; F.until = o.frames; F.every = o.every || 0; F.from = o.from || 0; F.tick = o.tick || null; F.done = false; F.on = true; };
  F.reset = (x, z) => { const p = host().player; F.clear(); F.held = []; p.warp = { x, y: 0, z }; p.lock = null; for (const k of ['hp', 'stamina', 'energy']) p.stats[k].cur = p.stats[k].max; for (const b of ['A', 'B', 'X', 'Y', 'L1', 'R1']) F.emit({ t: 'button', btn: b, pressed: false }); F.raw(0, 0); F.raw(0, 0, 'R'); };
  /** A fair fighter: locks, closes, light light heavy, rolls or guards what it could see coming. Kept standing (the bar is topped up). */
  F.bot = (f) => {
    const h = host(), p = h.player; F.k ??= 0; p.stats.hp.cur = Math.max(p.stats.hp.cur, p.stats.hp.max * 0.5);
    const near = mon().map((a) => [a, Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z)]).sort((a, b) => a[1] - b[1]); if (!near.length) { F.stick(0, 0); return; }
    let [m, d] = near[0]; const lk = p.lock && p.lock.hard ? h.world.actors.get(p.lock.actorId) : null; if (lk && lk.stats.hp.cur > 0) { m = lk; d = Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z); } else if (f % 20 === 0) F.tap('R1');
    const ux = (m.pos.x - p.pos.x) / (d || 1), uz = (m.pos.z - p.pos.z) / (d || 1), tele = near.find(([a, q]) => { const t = h.combat.telegraphOf(a.id); return q < 4 && t && t.phase === 'windup' && t.t01 > 0.7 && inView(a); });
    if (tele && f > (F.next || 0)) { F.next = f + 50; if (F.k++ % 2) { F.stick(uz, -ux); F.tap('B'); F.rollUntil = f + 6; } else F.tap('L1', 26); return; }
    if (f < (F.rollUntil || 0)) return;
    if (f % 12 === 0) { F.raw(0, 0); return; }   // the game reads a held stick against the yaw it was pressed at: let go now and then, as a thumb does
    if (d > 1.9) F.stick(ux, uz); else F.stick(0, 0);
    if (d < 2.6 && f % 17 === 0 && !down.has('L1')) F.tap(F.k++ % 3 === 2 ? 'Y' : 'X');
  };
  // ── The Hundred (film.mts JOB=horde): its own reads (scene.metadata.karateNeo, dev builds) ──
  const neo = () => scene.metadata.karateNeo, seenAt = (x, z) => { const m = scene.getTransformMatrix().m, y = 1.2, w = x * m[3] + y * m[7] + z * m[11] + m[15]; return w > 0 && Math.abs(x * m[0] + y * m[4] + z * m[8] + m[12]) < w && Math.abs(x * m[1] + y * m[5] + z * m[9] + m[13]) < w; };
  F.H = { on: false, rows: [], shots: [] };
  scene.onAfterRenderObservable.add(() => {
    const H = F.H; if (!H.on || !neo()) return;
    const n = neo(), h = window.__FEL_DEV__.hero(); let r = h; while (r.parent) r = r.parent;
    const p = { x: r.position.x, z: r.position.z };
    H.rows.push({ f: H.f, me: [+p.x.toFixed(2), +p.z.toFixed(2)], hits: n.hitsTaken, kos: n.kosTotal ?? 0, strikes: n.strikesAt, wave: n.wave, down: n.down ? 1 : 0, foes: n.turns.map((e) => [e.id, e.x, e.z, e.ph, seenAt(e.x, e.z) ? 1 : 0, e.in ? 1 : 0, e.ally ? 1 : 0]) });
    if (H.every && H.f % H.every === 0) H.shots.push(eng.getRenderingCanvas().toDataURL('image/jpeg', 0.8));
    H.f++; F.f = H.f;
    for (const [b, at] of down) if (F.f >= at) { F.emit({ t: 'button', btn: b, pressed: false }); down.delete(b); }
    scene.metadata.endlessProbe.heal();
    if (H.bot === 'fight' && !n.shop) {
      const near = n.turns.map((e) => [e, Math.hypot(e.x - p.x, e.z - p.z)]).sort((a, b) => a[1] - b[1])[0];
      if (near) {
        const [e, d] = near, land = n.nextLandIn;
        if (d > 1.5) F.stick((e.x - p.x) / d, (e.z - p.z) / d); else F.raw(0, 0);
        if (land >= 0 && land < 0.22 && H.f > (H.next || 0)) { H.next = H.f + 40; if (H.k++ % 3) F.tap('X', 22); }   // it answers two in three
        else if (d < 2 && H.f % 15 === 0 && !down.has('X')) F.tap(['A', 'A', 'B', 'A', 'A', 'Y'][H.b++ % 6]);
      } else F.raw(0, 0);
    }
    if (n.shop && H.f % 30 === 0) F.tap('B');
    if (H.f >= H.until) { H.on = false; H.done = true; }
  });
  F.horde = (o) => { if (!o.every) { scene.activeCamera.layerMask = 0; scene.shadowsEnabled = false; scene.postProcessesEnabled = false; for (const l of scene.layers) l.isEnabled = false; }   /* numbers only: nothing is drawn, the camera still looks */ Object.assign(F.H, { on: true, done: false, f: 0, rows: [], shots: [], until: o.frames, every: o.every || 0, bot: o.bot, k: 0, b: 0, next: 0 }); };
  return 'ok';
})();
