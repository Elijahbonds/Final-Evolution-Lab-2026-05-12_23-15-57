// lane/motion-3v3-3: FIVE MOVES IN THE REAL GAME, in either court mode: a dribble cut, a layup, a hook shot, an ankle slip and a dunk, each set up with the dev hooks and then
// PRESSED as a player presses it. Pictures from a camera beside the body that makes the move (and one row from the game's own camera), and the most any of its arm and leg
// joints turned in one drawn frame.
//   build the page with play-entry.mjs, then (the slip wants three deep at a high handle, so the probe's own page says yes: MB_SLIP in moves-build below):
//   PHONE=1 VIEW=390x844 WD_OFF=1 EXT=scripts/probes/motion-bar/moves-ext.mjs TAG=phone MB_MOVES=cut,layup,hook,slip,dunk node scripts/probes/hoops-gap/drive.mjs threevthree|onevone ext <out>
// MB_EVERY=1 a picture every frame, MB_FROM=30 the first frame that becomes one.
// Writes <out>/moves-<mode>-<TAG>/<move>-NN.jpg (the near camera), <move>-game-NN.jpg, and moves.json.
import fs from 'node:fs';
import path from 'node:path';
export default async function ({ ev, runFrames, say, result, OUT }) {
  const MODE = process.argv[2], LIST = (process.env.MB_MOVES ?? 'cut,layup,hook,slip,dunk').split(','), dir = path.join(OUT, `moves-${MODE}-${process.env.TAG || 'run'}`), EVERY = Number(process.env.MB_EVERY ?? 4); fs.mkdirSync(dir, { recursive: true });
  await runFrames(30); await ev(() => window.__FEL_DEV__.scene.metadata.perfGrade?.playTo(99));
  await ev(([MODE, quiet, layers]) => {
    const dev = window.__FEL_DEV__, scene = dev.scene, S = scene.metadata[MODE], top = (n) => { while (n && n.parent) n = n.parent; return n; }, clean = (x) => String(x).replace(/^mixamorig:?/, '').replace(/(_c\d+)+$/, '').replace(/_p\d+$/, '');
    const me = top(dev.hero()), BONES = ['LeftArm', 'LeftForeArm', 'RightArm', 'RightForeArm', 'LeftUpLeg', 'LeftLeg', 'RightUpLeg', 'RightLeg'];
    const body = (root) => { const sk = scene.skeletons.find((s) => s.bones.some((b) => { const t = b.getTransformNode(); return t && t.isDescendantOf(root); })); const by = new Map(sk.bones.map((b) => b.getTransformNode()).filter(Boolean).map((n) => [clean(n.name), n])); return { root, by }; };
    const foes = () => { const r = MODE === 'onevone' ? [S.foeRoot] : S.jobs().filter((j) => /^foe/.test(j.id)).map((j) => j.root); return r.map(top); }, mates = () => MODE === 'onevone' ? [] : S.jobs().filter((j) => /^mate/.test(j.id)).map((j) => top(j.root));
    const M = window.__mv = { me, foes, mates, S, on: false, every: 4, c: 0, cam: 'near', pics: [], turn: [], clips: [], of: null, was: null, stand: null };
    M.look = (root) => { M.of = body(root); M.was = null; };
    M.look(me);
    // drawn while it loads (the sky's light is baked by drawing), then only the frames that become pictures
    let draw = false; for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) { const o = WebGL2RenderingContext.prototype[k]; WebGL2RenderingContext.prototype[k] = function (...a) { if (draw) return o.apply(this, a); }; }
    const gid = CanvasRenderingContext2D.prototype.getImageData; CanvasRenderingContext2D.prototype.getImageData = function (x, y, w, h, ...r) { const d = gid.call(this, x, y, w, h, ...r); if (w === 64 && h === 64) d.data.fill(128); return d; };   // the black-picture watchdog
    let probe = null, back = null, take = false; const V3 = me.position.constructor;
    scene.onBeforeRenderObservable.add(() => {
      take = M.on && M.c++ % M.every === 0 && M.c > M.from; draw = take; if (!take || M.cam === 'game') return;
      if (!probe) { probe = scene.activeCamera.clone('movesCam'); probe.detachControl && probe.detachControl(); probe.parent = null; probe.lockedTarget = null; probe.fov = innerHeight > innerWidth ? 1.15 : 0.75; probe.minZ = 0.1; }
      const h = M.of.by.get('Hips').getAbsolutePosition(), at = new V3(h.x, Math.max(0.95, h.y + 0.1), h.z), eye = new V3(h.x + (h.x > 0 ? -3.1 : 3.1), at.y + 0.55, h.z + 1.6);
      back = scene.activeCamera; if (probe.setPosition) { probe.setTarget(at); probe.setPosition(eye); } else { probe.position.copyFrom(eye); probe.setTarget(at); } scene.activeCamera = probe; probe.getViewMatrix(true);
    });
    scene.onAfterRenderObservable.add(() => {
      if (M.on) {
        const q = BONES.map((n) => M.of.by.get(n).rotationQuaternion.clone()); if (M.was) { let m = 0, k = 0; q.forEach((a, i) => { const b = M.was[i], d = 2 * Math.acos(Math.min(1, Math.abs(a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w))) * 180 / Math.PI; if (d > m) { m = d; k = i; } }); M.turn.push([Math.round(m * 10) / 10, BONES[k]]); } else M.turn.push([0, '']); M.was = q;
        let best = '', bw = 0; for (const g of scene.animationGroups) { if (!g.isPlaying) continue; const t = g.targetedAnimations[0]?.target; if (!t?.isDescendantOf?.(M.of.root)) continue; const w = g.weight < 0 ? 1 : g.weight; if (w > bw) { bw = w; best = g.name.replace(/_c\d+$/, ''); } } M.clips.push(best);
        if (take && !quiet) M.pics.push(scene.getEngine().getRenderingCanvas().toDataURL('image/jpeg', 0.88));
      }
      if (back) { scene.activeCamera = back; back = null; } draw = false;
    }, undefined, true);
    if (layers) {   // MB_LAYERS=1 (or legs): which layer turned an arm (a leg): my four bones after the clips (label 0) and after every observer that changed them, and where the elbows and wrists are
      const sk = body(me), arm = (layers === 'legs' ? ['LeftUpLeg', 'LeftLeg', 'RightUpLeg', 'RightLeg', 'LeftFoot', 'RightFoot'] : ['LeftArm', 'LeftForeArm', 'RightArm', 'RightForeArm', 'LeftHand', 'RightHand']).map((n) => sk.by.get(n)), read = () => arm.slice(0, 4).flatMap((t) => { const q = t.rotationQuaternion; return [q.x, q.y, q.z, q.w]; }); M.labels = ['clips']; M.rows = []; let last = read();
      const at = () => [...arm.slice(1, 2), ...arm.slice(3)].flatMap((n) => { n.computeWorldMatrix(true); const p = n.getAbsolutePosition(), r = me.getAbsolutePosition(); return [p.x - r.x, p.y - r.y, p.z - r.z].map((v) => Math.round(v * 1e3) / 1e3); });
      const put = (id, force) => { const q = read(); if (M.on && (force || q.some((v, i) => Math.abs(v - last[i]) > 2e-4))) M.rows.push([M.turn.length, id, ...q.map((v) => Math.round(v * 1e4) / 1e4), ...at()]); last = q; };
      const wrap = (obs, name, first) => { const go = obs.notifyObservers; obs.notifyObservers = function (...a) { if (first) put(0, true); for (const ob of [...this._observers]) if (!ob.__w) { const f = ob.callback, id = M.labels.push(`${name}: ${String(f).replace(/\s+/g, ' ').slice(0, 160)}`) - 1; ob.__w = true; ob.callback = function (...b) { const r = f.apply(this, b); put(id); return r; }; } return go.apply(this, a); }; };
      wrap(scene.onAfterAnimationsObservable, 'afterAnimations', true); wrap(scene.onBeforeRenderObservable, 'beforeRender'); wrap(scene.onBeforeCameraRenderObservable, 'beforeCamera');
    }
    M.free = (root) => { const p = root.position; return [p.x, p.z]; };
    M.put = (root, x, z) => { root.position.x = x; root.position.z = z; };
    M.steer = (tx, tz, mag) => { const p = me.getAbsolutePosition(); window.__hg.steer(tx - p.x, tz - p.z, mag); return Math.hypot(tx - p.x, tz - p.z); };
    M.away = (keep = 0) => { foes().slice(keep).forEach((f, i) => M.put(f, 5.2 - i * 0.9, 9.5)); mates().forEach((f, i) => M.put(f, -5.2 + i, 9.5)); };
    M.playing = () => { let b = '', w = 0; for (const r of [me, ...foes()]) for (const g of scene.animationGroups) if (g.isPlaying && g.weight !== 0 && /ankle_slip/.test(g.name) && g.targetedAnimations[0]?.target?.isDescendantOf?.(r)) return foes().indexOf(r); return -1; };
  }, [MODE, process.env.NODRAW === '1', process.env.MB_LAYERS || '']);
  const emit = (e) => ev((e) => window.__bus.emit(e), e), btn = (b, on) => emit({ t: 'button', btn: b, pressed: on }), trig = (side, v) => emit({ t: 'trigger', side, value: v }), stop = () => ev(() => window.__hg.stick(0, 0));
  const logs = (from, re) => ev(([a, re]) => (window.__LOG || []).filter((l) => l.f >= a && new RegExp(re).test(l.m)).map((l) => l.m.slice(0, 120)), [from, re]), now = () => ev(() => window.__frameNo);
  const mine = async () => { for (let k = 0; k < 14; k++) { await ev(() => window.__mv.S.offense()); await runFrames(50); if (await ev((m) => m === 'onevone' ? window.__mv.S.possession() === 'mine' : window.__mv.S.carrier() === 'me', MODE)) return true; } return false; };
  const start = (cam) => ev(([cam, e, f]) => { const M = window.__mv; Object.assign(M, { on: true, every: e, from: f, c: 0, cam, pics: [], turn: [], clips: [], was: null, rows: [] }); }, [cam, EVERY, Number(process.env.MB_FROM ?? 0)]);
  const act = {   // each: set up, start(), press, let it play
    async cut(cam) { await ev(() => { const M = window.__mv; M.away(1); M.put(M.me, -0.6, 6.5); M.put(M.foes()[0], -0.2, 4.6); }); for (let k = 0; k < 12; k++) { await ev(() => window.__mv.steer(0, 0, 0.9)); await runFrames(2); } await start(cam); await ev(() => window.__hg.flick('upleft')); for (let k = 0; k < 24; k++) { await ev(() => window.__mv.steer(1.6, 0, 0.9)); await runFrames(2); } await stop(); return 'crossover|between|behind|HANDLE|STICK'; },
    async layup(cam) { await ev(() => { const M = window.__mv; M.away(1); M.put(M.me, 1.9, 5); M.put(M.foes()[0], 5, 9); }); let d = 99; for (let k = 0; k < 160 && d > 2.2; k++) { d = await ev(() => window.__mv.steer(0, -0.6, 0.72)); await runFrames(1); } await start(cam); await btn('X', true); await runFrames(24); await btn('X', false); await runFrames(40); await stop(); await runFrames(20); return 'finish|layup'; },
    async hook(cam) { await ev(() => { const M = window.__mv; M.away(1); M.put(M.me, 0.9, 2.4); M.put(M.foes()[0], 0.45, 1.45); }); await btn('L1', true); await trig('L', 1); for (let k = 0; k < 24; k++) { await runFrames(1); await ev((k) => { const M = window.__mv, p = M.me.position; if (k % 8 === 0) M.put(M.foes()[0], p.x * 0.6, p.z - 1.0); }, k); } await start(cam); await btn('X', true); await runFrames(26); await btn('X', false); await btn('L1', false); await trig('L', 0); await runFrames(54); return 'hook|post'; },
    async slip(cam) {
      await ev(() => { const M = window.__mv; M.away(1); M.put(M.me, -0.4, 5.6); M.put(M.foes()[0], -0.3, 4.3); window.__rnd0 = Math.random; Math.random = () => 0.001; window.__breakHard = true; M.look(M.foes()[0]); }); await start(cam);
      let hit = -1; for (const d of ['upleft', 'upright', 'left', 'upleft', 'upright', 'right', 'upleft', 'upright']) { await ev((d) => { const M = window.__mv, p = M.me.position; M.put(M.foes()[0], p.x + 0.15, p.z - 1.15); window.__hg.flick(d); M.steer(0, 0, 0.35); }, d); for (let k = 0; k < 14 && hit < 0; k++) { await runFrames(2); hit = await ev(() => window.__mv.playing()); } if (hit >= 0) break; }
      await stop(); if (hit > 0) await ev((h) => window.__mv.look(window.__mv.foes()[h - 1]), hit); await runFrames(70); await ev(() => { Math.random = window.__rnd0; window.__breakHard = false; }); return 'ankle|slip|broke|HANDLE'; },
    async dunk(cam) { await ev(() => { const M = window.__mv; M.away(0); M.put(M.me, 1.4, 6.8); if (M.S.tank) M.S.tank(); }); await trig('R', 1); let d = 99; for (let k = 0; k < 200 && d > 2.5; k++) { d = await ev(() => window.__mv.steer(0, -0.6, 1)); await runFrames(1); } await start(cam); await btn('X', true); await runFrames(8); await btn('X', false); await runFrames(86); await trig('R', 0); await stop(); await runFrames(20); return 'dunk|DUNK|slam'; },
  };
  const all = {}, IS = { cut: /crossover|between|behind/, layup: /layup|finger|euro|floater|reverse/, hook: /bball_hook/, slip: /ankle_slip/, dunk: /dunk_mc/ };
  for (let rep = 0; rep < Number(process.env.MB_REPS ?? 1); rep++) for (const name of LIST) for (const cam of (process.env.MB_CAMS ?? 'near,game').split(',')) {   // MB_REPS with NODRAW=1: numbers only, each move that many times
    let f0 = 0, re = '', got = null; for (let go = 0; go < 4 && !(got && got.clips.some((c) => IS[name].test(c))); go++) {   // (a try whose move did not come, a replay or a bump, is played again)
      if (!(await mine())) { say(`${name}: no possession`); continue; } await ev(() => window.__mv.look(window.__mv.me)); f0 = await now(); re = await act[name](cam);
      got = await ev(() => { const M = window.__mv; M.on = false; return { pics: M.pics, turn: M.turn, clips: M.clips, labels: M.labels, rows: M.rows }; }); await runFrames(100); } if (!got) continue; const tag = (cam === 'near' ? name : `${name}-${cam}`) + (rep ? `.${rep}` : '');
    for (const old of fs.readdirSync(dir)) if (new RegExp(`^${tag}-\\d+\\.jpg$`).test(old)) fs.unlinkSync(path.join(dir, old));
    if (process.env.NODRAW !== '1') got.pics.forEach((p, i) => fs.writeFileSync(path.join(dir, `${tag}-${String(i).padStart(2, '0')}.jpg`), Buffer.from(p.split(',')[1], 'base64')));
   if (got.rows?.length) fs.writeFileSync(path.join(dir, `${tag}-layers.json`), JSON.stringify({ labels: got.labels, rows: got.rows, clips: got.clips, turn: got.turn }));
    const w = got.turn.map((t, i) => [...t, i, got.clips[i]]).sort((a, b) => b[0] - a[0]).slice(0, 3); all[tag] = { worst: w, clips: got.clips.filter((c, i) => c !== got.clips[i - 1]), turn: got.turn, log: await logs(f0, re) }; fs.writeFileSync(path.join(dir, 'moves.json'), JSON.stringify(all));
    say(`${tag}: ${got.pics.length} pictures; fastest joint ${w.map((x) => `${x[0]} ${x[1]} f${x[2]} ${x[3]}`).join(' | ')}; clips ${all[tag].clips.join(' > ')}; log ${all[tag].log.slice(0, 4).join(' || ')}`);
  }
  result.moves = Object.fromEntries(Object.entries(all).map(([k, v]) => [k, v.worst]));
}
