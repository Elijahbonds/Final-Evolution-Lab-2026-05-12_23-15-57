// The in-page half of film.mts: plays a list of pad events on the frame clock (over _vclock-page.js), records every drawn frame of the fight
// (the swing or dodge in the sim, the clip on the body, hands, feet, hips) and photographs the frames asked for from the game camera and the side.
(() => {
  const dev = window.__FEL_DEV__, scene = dev.scene, eng = scene.getEngine(), adv = () => scene.metadata.adventure;
  const F = (window.__fm = { rows: [], shots: [], on: false, f: 0, script: [], shoot: null, busy: false, who: null, pins: [] });
  const emit = (e) => (window.__bus || dev.input).emit(e);
  const host = () => adv().host;
  const bodyOf = (id) => {
    const root = scene.getTransformNodeByName('adv_' + id); if (!root) return null;
    const under = (n) => { for (; n; n = n.parent) if (n === root) return true; return false; };
    const groups = scene.animationGroups.filter((g) => g.targetedAnimations.length && under(g.targetedAnimations[0].target));
    const bone = (name) => root.getDescendants(false).find((n) => n.name.replace(/_c\d+$|^Clone of /g, '') === name && n.getClassName() === 'TransformNode');
    const pts = {}; for (const b of ['LeftHand', 'RightHand', 'LeftFoot', 'RightFoot', 'Hips', 'Head', 'Spine2', 'LeftForeArm', 'RightForeArm']) pts[b] = bone(b);
    return { root, groups, pts };
  };
  F.body = {};
  F.get = (id) => (F.body[id] ??= bodyOf(id));
  const r3 = (v) => [+v.x.toFixed(3), +v.y.toFixed(3), +v.z.toFixed(3)];
  scene.onAfterRenderObservable.add(() => {
    if (!F.on || F.busy) return;
    const h = host(), p = h.world.actors.get(F.who || h.playerId), fs = window.__FM.fightStateOf(p), b = F.get(p.id);
    const clips = b ? b.groups.filter((g) => g.isPlaying).map((g) => [g.name, +(g.animatables[0] && g.animatables[0].weight >= 0 ? g.animatables[0].weight : g.weight >= 0 ? g.weight : 1).toFixed(2), +((g.animatables[0] && g.animatables[0].masterFrame) || 0).toFixed(1)]) : null;
    const bones = {}; if (b) for (const k in b.pts) if (b.pts[k]) bones[k] = r3(b.pts[k].getAbsolutePosition());
    const pose = scene.getTransformNodeByName('adv_' + p.id + '_pose'), ov = pose && pose.metadata && pose.metadata.fight && pose.metadata.fight.over;
    const row = { over: ov && ov.weight > 0 ? [ov.clip, +ov.weight.toFixed(2)] : null, turn: pose ? +pose.rotation.y.toFixed(2) : 0, f: F.f, t: +h.tSec.toFixed(3), st: p.state, move: fs.move ? fs.move.id : null, mt: fs.move ? +fs.moveT.toFixed(3) : 0, hit: fs.moveHitDone, dash: +fs.dashSec.toFixed(3), roll: +fs.rollSec.toFixed(3), hom: +fs.homingSec.toFixed(3),
      guard: fs.guardWasHeld, cast: F.castOf(h, p), hid: F.hidden(b, p), stun: +p.stunSec.toFixed(2), inv: +p.iframeSec.toFixed(2), pos: r3(p.pos), yaw: +p.facingYaw.toFixed(2), sp: +Math.hypot(p.vel.x, p.vel.z).toFixed(2), sta: Math.round(p.stats.stamina.cur), clips, bones, ev: F.ev.splice(0) };
    F.rows.push(row);
    if (F.shoot && F.shoot(row)) {
      F.busy = true;
      try {
        const cam = scene.activeCamera, cv = eng.getRenderingCanvas(), img = {};
        if (F.views.includes('game')) img.game = cv.toDataURL('image/jpeg', 0.82);
        if (F.views.includes('side')) {
          const at = p.pos, k = F.sideYaw ?? p.facingYaw, R = F.sideR ?? 4.2;
          const pos = cam.position.clone(), rot = cam.rotation.clone(), rq = cam.rotationQuaternion && cam.rotationQuaternion.clone(), up = cam.upVector.clone(), par = cam.parent, fov = cam.fov;
          const V = pos.constructor; cam.parent = null; cam.rotationQuaternion = null; cam.fov = 0.7;
          cam.position.set(at.x + Math.cos(k) * R, at.y + 1.15, at.z - Math.sin(k) * R); cam.setTarget(new V(at.x + Math.sin(k) * 0.5, at.y + 0.95, at.z + Math.cos(k) * 0.5)); cam.getViewMatrix(true);
          const ob = scene.onBeforeRenderObservable, tell = ob.notifyObservers; ob.notifyObservers = () => true;   // the side picture must not drive the game (the see-through rule judged the view from this camera)
          try { scene.render(); } finally { ob.notifyObservers = tell; } img.side = cv.toDataURL('image/jpeg', 0.82);
          cam.parent = par; cam.position.copyFrom(pos); cam.rotation.copyFrom(rot); cam.rotationQuaternion = rq; cam.upVector.copyFrom(up); cam.fov = fov; cam.getViewMatrix(true);
        }
        F.shots.push({ f: F.f, ...img });
      } finally { F.busy = false; }
    }
    F.f++;
    for (const pin of F.pins) pin();
    for (const s of F.script) if (s[0] === F.f) for (const e of s[1]) emit(e);
    if (F.f >= F.until) { F.on = false; F.done = true; }
  });
  // is the hero hidden? how many of head, chest and hips have a SOLID foe on the line from the camera (3 = nothing of them to be seen)
  F.hidden = (b, p) => {
    const cam = scene.activeCamera; if (!b || !cam || !window.__FM.Ray) return 0; const eye = cam.globalPosition, V = eye.constructor; let n = 0;
    const foes = scene.meshes.filter((m) => { if (!m.isEnabled() || !m.isVisible || m.visibility < 0.5) return false; for (let r = m.parent; r; r = r.parent) { const k = /^adv_(.+)$/.exec(r.name); if (k && !r.parent) return k[1] !== p.id && k[1] !== 'partner'; } return false; });
    for (const k of ['Head', 'Spine2', 'Hips']) { const q = b.pts[k]; if (!q) continue; const d = q.getAbsolutePosition().subtract(eye), l = d.length(); const ray = new window.__FM.Ray(eye.clone(), d.scale(1 / l), l - 0.12); if (foes.some((m) => { const h = ray.intersectsMesh(m, false); return h.hit && h.distance < l - 0.12; })) n++; }
    return n; };
  F.castOf = (h, p) => h.magic.castingOf(p.id)?.spell.shape ?? null;
  F.ev = [];
  F.hook = () => { const h = host(); if (F.hooked === h) return; F.hooked = h;
    h.bus.on('damage', (e) => F.ev.push([e.sourceId, e.targetId, e.outcome, e.amount, e.via]));
    h.bus.on('ko', (e) => F.ev.push(['ko', e.actorId])); };
  F.run = (o) => { F.hook(); F.rows = []; F.shots = []; F.f = 0; F.until = o.frames; F.script = o.script || []; F.who = o.who || null; F.sideYaw = o.sideYaw; F.sideR = o.sideR; F.views = o.views || ['game', 'side']; F.done = false; F.ev.length = 0;
    F.shoot = o.every ? (r) => r.f >= (o.from || 0) && (r.f - (o.from || 0)) % o.every === 0 : null; F.on = true; for (const s of F.script) if (s[0] === 0) for (const e of s[1]) emit(e); };
  // THE SCRIPTED FIGHTER: locks, closes, throws light light heavy, answers a wind-up with a guard, a parry or a roll in turn, until every foe is
  // down. It plays through the pad (the stick in the camera's frame), as a person does.
  const camFwd = () => { const v = scene.activeCamera.getForwardRay(1).direction, l = Math.hypot(v.x, v.z) || 1; return { x: v.x / l, z: v.z / l }; };
  F.stick = (wx, wz) => { const c = camFwd(); emit({ t: 'stick', side: 'L', x: wx * c.z - wz * c.x, y: -(wx * c.x + wz * c.z) }); };
  const down = new Map();
  F.tap = (btn, n = 2) => { emit({ t: 'button', btn, pressed: true }); down.set(btn, F.f + n); };
  F.bot = () => {
    const h = host(), p = h.player, f = F.f; F.answer ??= 0; F.k ??= 0;
    for (const [b, at] of down) if (f >= at) { emit({ t: 'button', btn: b, pressed: false }); down.delete(b); }
    p.stats.hp.cur = Math.max(p.stats.hp.cur, p.stats.hp.max * 0.5);   // the fighter is here to show its moves, not to lose
    let m = null, d = 1e9; for (const a of h.world.actors.values()) if ((a.kind === 'monster' || a.kind === 'boss') && a.stats.hp.cur > 0 && !/^wisp|anchor/.test(a.id)) { const q = Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z); if (q < d) { d = q; m = a; } }
    // first a dash with no lock, then a spell whenever there is room for one
    if (m && f < 40) { F.stick((m.pos.x - p.pos.x) / (d || 1), (m.pos.z - p.pos.z) / (d || 1)); if (f === 12) F.tap('B'); return; }
    if (F.trig && f >= F.trig) { emit({ t: 'trigger', side: 'R', value: 0 }); F.trig = 0; }
    if (m && d > 3 && d < 14 && f > (F.nextCast || 0)) { F.nextCast = f + 150; F.trig = f + 4; emit({ t: 'trigger', side: 'R', value: 1 }); }
    if (!m || d > 90) { F.stick(0, 0); if ((F.idle = (F.idle || 0) + 1) > 90) { F.won = true; F.until = f; } return; } F.idle = 0;
    const lk = p.lock && p.lock.hard ? h.world.actors.get(p.lock.actorId) : null; if (lk && lk.stats.hp.cur > 0) { m = lk; d = Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z); } else if (f % 20 === 0) F.tap('R1');
    const ux = (m.pos.x - p.pos.x) / (d || 1), uz = (m.pos.z - p.pos.z) / (d || 1); const tele = [...h.world.actors.values()].map((a) => [a, h.combat.telegraphOf(a.id)?.phase, h.combat.telegraphOf(a.id)?.t01]).find(([a, ph, t]) => ph === 'windup' && t > 0.75 && Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) < 3.5);
    if (tele && f > (F.next || 0)) { const k = F.answer++ % 3; F.next = f + 45; if (k === 2) { F.stick(uz, -ux); F.tap('B'); F.rollUntil = f + 4; } else F.tap('L1', 30); return; }
    if (f < (F.rollUntil || 0)) return;
    if (d > 1.9) F.stick(ux, uz); else F.stick(0, 0);
    if (d < 2.6 && f % 17 === 0 && !down.has('L1')) F.tap(F.k++ % 3 === 2 ? 'Y' : 'X');
  };
  return 'ok';
})();
