// lane/motion-bar: THE GAME, FILMED. The real mode with its ball and rim, chosen moves, the same presses on the same frames every run, so
// a run with a knob off and one with it on can be put side by side (../hoops-gap/drive.mjs `ext`).
//   ANY_MODE=1 EXT=scripts/probes/motion-bar/film-ext.mjs FEEL='{"anim.captureMovesOn":2}' TAG=on MB_FILM=tomahawk,windmill \
//     node scripts/probes/hoops-gap/drive.mjs dunk ext <out>
//   dunk: tomahawk windmill spin360 betweenlegs eastbay reverse power (called on the practice runway) · onevone: crossjumper scoop
//   env: MB_EVERY (a picture every n frames, 3 = 20 a second) MB_CAM=game|near (near: a plain camera three metres to the side)
//        MB_FOOT=two (the gather held: off both feet)
//        MB_FILM=betweenlegs:nopress (also :hang :late :one = no slam press, slam held, the trick called half a second late, off one foot)
//        MB_FILM=betweenlegs+tap (a second trick 0.35 s after the first) · :beat (called on the rise) · :ground (in the last strides, before the feet leave; :groundone = off one foot, :groundstick = the stick held to the side in place of the d-pad) · every trick of core/DunkSystem DUNK_TRICKS, and the 720
//        MB_FILM=spin360:lob (a lob on the run, the 360 called while it is up; :loblate = after the catch) MB_LOB=B MB_LOB_AT=7
//        MB_CONTEST=1 (the contest itself, with its replay, not the practice runway) MB_TAIL=110 (frames after the press)
//        MB_NODRAW=1 (bones only, no pictures: a check run)
// (frames are counted from the start of each move's own film; `log` gives the game's lines on those frames)
// Writes <out>/film-<TAG>/<move>/NNN.jpg and <move>.json: for every frame the bones, the ball, the rim and what the clip was.
import fs from 'node:fs';
import path from 'node:path';
const TRICK = { tomahawk: ['up', 'Y'], windmill: ['up', 'A'], spin360: ['right', 'B'], betweenlegs: ['down', 'B'], eastbay: ['down', 'Y'], scorpion: ['right', 'Y'], lostfound: ['left', 'B'], hideseek: ['left', 'A'], cradle: ['right', 'A'],
  clutch: ['down', 'A'], behindback: ['left', 'Y'], fakeback: ['left', 'X'], doubleeastbay: ['down', 'X'], windmill360: ['up', 'X'], fakeeastbay: ['right', 'X'], tap: ['up', 'B'], spin720: ['right', 'B', 2], aut360: ['right', 'B'] }, SLAM = { power: [0, -1], reverse: [0, 1] };
export default async function ({ ev, runFrames: frames, say, result, OUT }) {
  const FPS = Number(process.env.PROBE_FPS || 60), runFrames = (n) => frames(Math.max(1, Math.round(n * FPS / 60)));   // every wait below is in sixtieths of a second, whatever the frame's length
  const MODE = process.argv[2], EVERY = Number(process.env.MB_EVERY ?? 3), CAM = process.env.MB_CAM ?? 'game', TAG = process.env.TAG || 'run', LIST = (process.env.MB_FILM || (/^dunk/.test(MODE) ? 'tomahawk,power,windmill,spin360,reverse' : 'crossjumper,scoop')).split(',');
  await ev(([cam, nodraw, own]) => {
    const dev = window.__FEL_DEV__, scene = dev.scene, top = (n) => { while (n && n.parent) n = n.parent; return n; }, root = top(dev.hero()), clean = (n) => String(n).replace(/^mixamorig:?/, '').replace(/(_c\d+)+$/, '');
    const sk = scene.skeletons.find((s) => s.bones.some((b) => { const t = b.getTransformNode(); return t && t.isDescendantOf(root); })), nodes = sk.bones.map((b) => b.getTransformNode()).filter(Boolean), names = nodes.map((n) => clean(n.name)), hips = nodes[names.indexOf('Hips')];
    const M = window.__film = { on: false, every: 3, c: 0, names, reset() { this.f = []; this.P = []; this.Q = []; this.W = []; this.ball = []; this.clip = []; this.L = []; this.pics = []; this.c = 0; this.eye = null; this.close = [99, '', 0]; } }; M.reset();
    const others = scene.skeletons.filter((x) => x !== sk).map((x) => { const b = x.bones.find((b) => /Head$/.test(b.name)), t = b && b.getTransformNode(); return t && [t, top(t).name]; }).filter(Boolean);   // how near the camera comes to anybody else's head
    const ball = () => scene.meshes.find((m) => m.name === 'ball' && m.metadata && m.metadata.felPalmMirrorLeft) || scene.meshes.find((m) => /^(ball|hoops?_?ball)$/i.test(m.name) && m.isEnabled());
    let draw = false; for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) { const o = WebGL2RenderingContext.prototype[k]; WebGL2RenderingContext.prototype[k] = function (...a) { if (draw) return o.apply(this, a); }; }
    const gid = CanvasRenderingContext2D.prototype.getImageData; CanvasRenderingContext2D.prototype.getImageData = function (x, y, w, h, ...r) { const d = gid.call(this, x, y, w, h, ...r); if (w === 64 && h === 64) d.data.fill(128); return d; };   // the black-screen watch sees a grey picture
    let probe = null, was = null, take = false; const V3 = hips.getAbsolutePosition().constructor, r4 = (x) => Math.round(x * 1e4) / 1e4;
    scene.onBeforeRenderObservable.add(() => {
      take = M.on && !nodraw && (M.c++ % M.every) === 0; draw = take; if (!take || cam === 'game') return;
      if (!probe) { probe = scene.activeCamera.clone('filmCam'); probe.detachControl && probe.detachControl(); probe.parent = null; probe.lockedTarget = null; probe.fov = 0.72; probe.minZ = 0.1; }
      if (cam === 'own') {   // where the owner's own video was filmed from (scratch only: numbers read off his picture), against this ring
        const [f, cx, cy, cz, y, t, r] = own.q, rim = scene.meshes.find((m) => /rim/i.test(m.name) && m.isEnabled()).getAbsolutePosition(), a = -own.way * Math.PI / 180, c = Math.cos(a), n = Math.sin(a);
        const go = (v, o) => new V3(o * rim.x + v[0] * c + v[2] * n, v[1], o * rim.z - (-v[0] * n + v[2] * c)), d = [Math.sin(y) * Math.cos(t), Math.sin(t), Math.cos(y) * Math.cos(t)], h = Math.hypot(d[2], d[0]), R = [-d[2] / h, 0, d[0] / h], U = [R[1] * d[2] - R[2] * d[1], R[2] * d[0] - R[0] * d[2], R[0] * d[1] - R[1] * d[0]], up = U.map((u, i) => u * Math.cos(r) - R[i] * Math.sin(r));
        was = scene.activeCamera; probe.fov = 2 * Math.atan(own.h / 2 / (f * 1000)); const P = go([cx, cy, cz], 1), T = P.add(go(d, 0)), Up = go(up, 0).normalize(), Mx = probe.getViewMatrix().constructor;
        probe._getViewMatrix = function () { this._position.copyFrom(P); Mx.LookAtLHToRef(P, T, Up, this._viewMatrix); return this._viewMatrix; }; scene.activeCamera = probe; probe.minZ = 2;
        // nothing that stands behind his ring in the venue may stand in front of this camera (the picture only: the game has them)
        M.hid = scene.meshes.filter((m) => { if (!m.isVisible || !m.isEnabled() || m.isDescendantOf(root) || m === ball() || /rim|net|hoop|board|glass|floor|court|ground|sky|line|paint/i.test(m.name)) return false; const b = m.getBoundingInfo().boundingBox; return b.minimumWorld.z < rim.z - 0.5 && b.minimumWorld.z > -60 && b.maximumWorld.y > 0.3 && b.maximumWorld.z < 6; }); for (const m of scene.meshes) if (m.isVisible && /^(player_ring|player_tag|shot_meter|fr_shock)/.test(m.name)) M.hid.push(m); for (const m of M.hid) m.isVisible = false;   // (and no rings, tag or meter)
        M.hidden = M.hid.map((m) => m.name).join(',').slice(0, 1500);   // (the game's camera is one that turns round a point: its view is written whole) probe.getViewMatrix(true); return;
      }
      const h = hips.getAbsolutePosition(); M.eye = M.eye || new V3(h.x + 3.4, 1.9, h.z - 2.2); M.eye.z += (h.z - 1.4 - M.eye.z) * 0.12; const at = new V3(h.x, Math.max(1.1, h.y + 0.35), h.z - 0.2);
      was = scene.activeCamera; if (probe.setPosition) { probe.setTarget(at); probe.setPosition(M.eye.clone()); } else { probe.position.copyFrom(M.eye); probe.setTarget(at); } scene.activeCamera = probe; probe.getViewMatrix(true);
    });
    scene.onAfterRenderObservable.add(() => {
      if (M.on) {
        M.f.push(M.f.length); M.L.push((window.__LOG || []).length); M.P.push(nodes.map((n) => { const p = n.getAbsolutePosition(); return [r4(p.x), r4(p.y), r4(p.z)]; })); M.Q.push(nodes.map((n) => { const q = n.rotationQuaternion || n.rotation.toQuaternion(); return [r4(q.x), r4(q.y), r4(q.z), r4(q.w)]; }));
        M.W.push(['Head', 'Spine2', 'Hips'].map((k) => { const m = nodes[names.indexOf(k)].getWorldMatrix().m; return [0, 1, 2, 4, 5, 6, 8, 9, 10].map((i) => r4(m[i])); }));   // which way the head, the chest and the hips face (their axes in the world)
        const b = ball(), p = b && b.getAbsolutePosition(); M.ball.push(p ? [r4(p.x), r4(p.y), r4(p.z), b.parent ? clean(b.parent.name) : ''] : null);
        let best = null; for (const g of scene.animationGroups) { if (!g.isPlaying) continue; const t = g.targetedAnimations[0] && g.targetedAnimations[0].target; if (!t || !t.isDescendantOf || !t.isDescendantOf(root)) continue; const w = g.weight < 0 ? 1 : g.weight; if (!best || w > best[1]) best = [g.name.replace(/_c\d+$/, ''), w, g.animatables && g.animatables[0] ? r4(g.animatables[0].masterFrame) : -1]; } M.clip.push(best);
        const eye = scene.activeCamera.globalPosition; for (const [t, who] of others) { if (!t.isEnabled()) continue; const p = t.getAbsolutePosition(), m = Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z); if (m < M.close[0]) M.close = [r4(m), who, M.f.length - 1]; }
        if (take) M.pics.push(scene.getEngine().getRenderingCanvas().toDataURL('image/jpeg', 0.9));
      }
      if (was) { scene.activeCamera = was; was = null; } if (M.hid) { for (const m of M.hid) m.isVisible = true; M.hid = null; } draw = false;
    }, undefined, true);
  }, [CAM, process.env.MB_NODRAW === '1', process.env.MB_OWN ? JSON.parse(process.env.MB_OWN) : null]);
  const emit = (e) => ev((e) => window.__bus.emit(e), e), btn = (b, on) => emit({ t: 'button', btn: b, pressed: on }), stick = (x, y, side = 'L') => emit({ t: 'stick', side, x, y }), turbo = (v) => emit({ t: 'trigger', side: 'R', value: v });
  const tap = async (b, n = 5) => { await btn(b, true); await runFrames(n); await btn(b, false); }, frame = () => ev(() => (window.__LOG || []).length), logs = (f0, re) => ev(([f0, re]) => (window.__LOG || []).map((l, i) => [i, l.m.slice(0, 200)]).filter((l) => l[0] >= f0 && new RegExp(re).test(l[1])), [f0, re]);
  const start = () => ev((e) => { const M = window.__film; M.reset(); M.every = e; M.on = true; }, EVERY), dir = path.join(OUT, 'film-' + TAG); fs.mkdirSync(dir, { recursive: true });
  const save = async (name, f0, extra) => {
    const got = await ev(() => { const M = window.__film; M.on = false; return { names: M.names, f: M.f, P: M.P, Q: M.Q, W: M.W, ball: M.ball, clip: M.clip, close: M.close, hidden: M.hidden, L: M.L, pics: M.pics }; }), pics = got.pics; delete got.pics;
    const d = path.join(dir, name); fs.mkdirSync(d, { recursive: true }); for (const old of fs.readdirSync(d)) if (/^\d+\.jpg$/.test(old)) fs.unlinkSync(path.join(d, old));
    pics.forEach((p, i) => fs.writeFileSync(path.join(d, String(i).padStart(3, '0') + '.jpg'), Buffer.from(p.split(',')[1], 'base64')));
    fs.writeFileSync(path.join(dir, name + '.json'), JSON.stringify({ ...got, L: undefined, ...extra, log: (await logs(f0, '.')).map(([i, m]) => [Math.max(0, got.L.findIndex((n) => n > i)), m]) })); say(`${name}: ${got.f.length} frames, ${pics.length} pictures; nearest other head to the camera ${got.close.join(' ')}; ` + (await logs(f0, 'DUNK-(LAUNCH|TRICK|SLAM|PRACTICE)|shot|SHOT|finish|MOVE\\]')).slice(0, 7).map((l) => l.join(' ').slice(0, 110)).join(' | '));
  };
  if (/^dunk/.test(MODE)) {   // (the Dunk Duel: with MB_CONTEST=1)
    await runFrames(90); if (process.env.MB_CONTEST !== '1') await tap('R1'); await runFrames(60);
    for (const entry of LIST) { const [name, how = ''] = entry.split(':'), two = process.env.MB_FOOT === 'two' && !['one', 'groundone'].includes(how), onFloor = how.startsWith('ground');
      const f0 = await frame(); await start(); await stick(0, -1); await runFrames(30); await turbo(1); if (two) await emit({ t: 'trigger', side: 'L', value: 1 });
      const lobbed = how === 'lob' || how === 'loblate';   // a lob on the run (MB_LOB: the button, from MB_LOB_AT m), then the trick called while it is up (:lob) or after the catch as today (:loblate)
      if (lobbed) { const far = () => ev(() => { let r = window.__FEL_DEV__.hero(); while (r.parent) r = r.parent; const m = window.__FEL_DEV__.scene.meshes.find((m) => /(^|_)rim$/i.test(m.name) && m.isEnabled()); return r.getAbsolutePosition().z - m.getAbsolutePosition().z; });
        for (let k = 0; k < 240 && (await far()) > Number(process.env.MB_LOB_AT ?? 7); k++) await runFrames(1); await tap(process.env.MB_LOB ?? 'B', 4);
        for (let k = 0; k < 60 && !(await logs(f0, '^\\[LOB\\]')).length; k++) await runFrames(1);
        if (how === 'lob') { await emit({ t: 'dpad', dir: 'right', pressed: true }); await runFrames(4); await tap('B', 4); await runFrames(2); await emit({ t: 'dpad', dir: 'right', pressed: false }); } }
      if (onFloor) { for (let k = 0; k < 270 && !(await logs(f0, 'gather stride at')).length; k++) await runFrames(1); if (how === 'groundstick') await stick(1, 0); else await emit({ t: 'dpad', dir: TRICK[name][0], pressed: true }); await runFrames(1); await tap(TRICK[name][1], 3); if (how === 'groundstick') await stick(0, 0); else await emit({ t: 'dpad', dir: TRICK[name][0], pressed: false }); }   // chosen in the last strides
      let up = 0; for (let k = 0; k < 90 && !up; k++) { await runFrames(onFloor ? 1 : 3); up = (await logs(f0, 'DUNK-LAUNCH')).length; if (k === 50 && !up) await turbo(0); }
      if (two) await emit({ t: 'trigger', side: 'L', value: 0 }); await turbo(0); await stick(0, 0); if (name === 'aut360') { await runFrames(1); await stick(0, -1); } const [T, T2] = name.split('+').map((n) => TRICK[n]); if (how === 'late') await runFrames(30); if (how === 'beat') await runFrames(12); if (how === 'loblate') for (let k = 0; k < 60 && !(await logs(f0, 'CAUGHT')).length; k++) await runFrames(1);
      if (T && how !== 'lob' && !onFloor) { await emit({ t: 'dpad', dir: T[0], pressed: true }); await runFrames(T[1] === 'A' ? 18 : 5); await tap(T[1], 4); if (T[2]) { await runFrames(3); await tap(T[1], 4); }   // (an A within 250 ms of the line's own take-off is the jump press arriving late: LATE_JUMP_MS)
      await runFrames(3); await emit({ t: 'dpad', dir: T[0], pressed: false });
        if (T2) { await runFrames(14); await emit({ t: 'dpad', dir: T2[0], pressed: true }); await runFrames(3); await tap(T2[1], 4); await emit({ t: 'dpad', dir: T2[0], pressed: false }); } } else if (SLAM[name]) await stick(...SLAM[name]);
      if (name === 'aut360') await stick(0, 0);   // (it is the 360 with the two-hand slam's stick held at the press)
      if (how === 'tooearly') { await runFrames(24); await tap('A', 4); }   // well before the window opens
      let open = false; for (let k = 0; k < 80 && !open; k++) { await runFrames(1); open = await ev(() => /open|beat/.test(String((window.__hudNow || {}).slamBeat || ''))); }
      if (how === 'toolate') for (let k = 0, shut = 0; k < 120 && shut < 10; k++) { await runFrames(1); shut = await ev(() => /open|beat/.test(String((window.__hudNow || {}).slamBeat || ''))) ? 0 : shut + 1; }   // (shut, and shut for good: the word can blink off for a frame)
      await runFrames(how === 'toolate' ? 1 : 2); if (how !== 'nopress' && how !== 'tooearly') await tap('A', how === 'hang' ? 75 : 5); await stick(0, 0); await runFrames(Number(process.env.MB_TAIL ?? 110)); await save(how ? name + '-' + how : name, f0, { rim: await ev(() => { const m = window.__FEL_DEV__.scene.meshes.find((m) => /rim/i.test(m.name) && m.isEnabled()); const p = m && m.getAbsolutePosition(); return p ? [m.name, p.x, p.y, p.z] : null; }) });
      await runFrames(Number(process.env.MB_GAP ?? 260));   // the practice runway comes back by itself (MB_GAP=1 with MB_CONTEST=1 and a long MB_TAIL: the whole contest is in the films, the rival's turns too)
    }
  } else {
    const S = (fn) => ev((f) => window.__FEL_DEV__.scene.metadata.onevone[f](), fn), steer = (m) => ev((mag) => { let r = window.__FEL_DEV__.hero(); while (r.parent) r = r.parent; const p = r.getAbsolutePosition(), tx = -p.x, tz = -0.6 - p.z, l = Math.hypot(tx, tz) || 1; window.__hg.steer(tx / l, tz / l, mag); return Math.hypot(tx, tz); }, m);
    for (const name of LIST) {
      for (let k = 0; k < 12; k++) { await S('offense'); await runFrames(40); if (await ev(() => window.__FEL_DEV__.scene.metadata.onevone.possession() === 'mine')) break; } await runFrames(50); const f0 = await frame(); await start(); await runFrames(20);
      if (name === 'crossjumper') { await steer(0.8); await runFrames(12); await ev(() => window.__hg.flick('ul')).catch(() => 0); await stick(-0.75, -0.75, 'R'); await runFrames(5); await stick(0, 0, 'R'); await runFrames(34); await stick(0, 0); await runFrames(4); await btn('X', true); for (let k = 0; k < 80; k++) { await runFrames(1); if (await ev(() => { const h = window.__hudNow || {}, g = String(h.shotMeterGreen || '').split(',').map(Number); return +h.shotMeterT > 0 && g.length > 1 && +h.shotMeterT >= g[0]; })) break; } await btn('X', false); await runFrames(80); }
      else { // the defender stands beside the lane, as a beaten man does: the scoop is the layup a body is on
        let d = 99; for (let k = 0; k < 120 && d > 2.15; k++) { d = await steer(1); await ev((near) => { let r = window.__FEL_DEV__.hero(); while (r.parent) r = r.parent; const f = window.__FEL_DEV__.scene.metadata.onevone.foeRoot, p = r.position; f.position.x = near ? p.x + 0.9 : 5; f.position.z = near ? p.z + 0.1 : 9; }, d <= 2.15); await runFrames(d <= 2.15 ? 1 : 2); }
        await tap('X', 26); await runFrames(24); await stick(0, 0); await runFrames(60);
      }
      await save(name, f0, {}); await runFrames(120);
    }
  }
  result.film = { list: LIST };
}
