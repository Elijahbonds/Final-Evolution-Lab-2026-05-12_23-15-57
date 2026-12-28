// WHAT EACH BODY REALLY PLAYS, mode by mode (lane/anim-wiring). The real mode (load / onInput / update), the real CharacterLibrary
// spawns, the real animators, on a NullEngine with a bot on the controls; a recorder on every animator.
//
//   FEL_PUBLIC=<checkout with models>/public npx tsx scripts/probes/anim-wiring/run.ts <mode> [seconds] [seed] [out.json]
//
// It reports, per body role: the clips asked for → the clips that played, requests another clip answered, refusals, one-shots cut off
// by the next clip (and how far in), frames with nothing playing or a finished clip holding, one-frame pose jumps at a clip change, and
// each press the game answered (a banner, a sound, a score) that moved no clip on the hero.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { installShims, noop, startClock, stopClock, advance, missingFiles, PUBLIC } from './shims';

async function main(): Promise<void> {
const [, , MODE = 'onevone', SECS = '40', SEED = '1', OUT = ''] = process.argv;
installShims();
let s = Number(SEED) * 7919 + 13; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
Math.random = rnd;
const quiet = !process.env.LOUD;
const logs = { missing: new Map<string, number>(), refused: new Map<string, number>(), errors: new Map<string, number>() };
const bump = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
const realErr = console.error.bind(console), realLog = console.log.bind(console);
console.error = (...a: any[]) => {
  const t = a.map((x) => (x instanceof Error ? x.stack ?? x.message : String(x))).join(' ');
  const mm = /MISSING CLIP "([^"]+)"/.exec(t), rr = /REFUSED cross-mode clip "([^"]+)"/.exec(t);
  if (mm) bump(logs.missing, mm[1]); else if (rr) bump(logs.refused, rr[1]); else if (!/usable uniform|SKINNING STALL/.test(t)) bump(logs.errors, t.slice(0, 400));
  if (!quiet) realErr(...a);
};
console.warn = (...a: any[]) => { if (/usable uniform/.test(a.map(String).join(' '))) return; bump(logs.errors, 'warn: ' + a.map(String).join(' ').slice(0, 240)); if (!quiet) realErr(...a); };
if (quiet) { console.info = () => undefined; console.debug = () => undefined; console.log = () => undefined; }

const { NullEngine, Scene, TargetCamera, Vector3, HemisphericLight, Tools } = await import('@babylonjs/core');
(Tools as any).GetAbsoluteUrl = (u: string) => (/^(https?:|data:|blob:)/.test(u) ? u : `http://localhost${u.startsWith('/') ? '' : '/'}${u}`);
const { __setHavokWasmBinary } = await import('../../../lib/babylon/core/Physics');
try { __setHavokWasmBinary(readFileSync(join(process.cwd(), 'node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm'))); } catch (e) { realErr('havok', e); }
const { CharacterAnimator } = await import('../../../lib/babylon/anim/CharacterAnimator');
const { CharacterLibrary } = await import('../../../lib/babylon/core/CharacterLibrary');
const { ledgerFor } = await import('../../../lib/babylon/anim/clipScope');
const { SoundKit } = await import('../../../lib/babylon/audio/SoundKit');
const { MODES } = await import('../../../lib/babylon/modes/registry');
const { CameraDirector } = await import('../../../lib/babylon/core/CameraDirector');
const { MomentumBus } = await import('../../../lib/babylon/core/MomentumBus');
const { InputBus } = await import('../../../lib/babylon/core/InputBus');
const { InputBuffer } = await import('../../../lib/babylon/core/gameFeel');
const { GroundLock } = await import('../../../lib/babylon/anim/importSanitizer');

if (process.env.FEEL) { const F = await import('../../../lib/feel-panel/feel'); F.setFeelUser(true); F.setFeelSession(null); for (const [k, v] of Object.entries(JSON.parse(process.env.FEEL))) F.setFeelOverride(k, Number(v)); }   // FEEL='{"knob":0}': an A/B
const def = MODES[MODE]; if (!def) throw new Error(`no mode ${MODE}: ${Object.keys(MODES).join(' ')}`);

// ── the recorder ──
interface Body { id: string; role: string; url: string; a: any; root: any; bones: { name: string; node: any; q: [number, number, number, number] | null; rest: any }[]; asked: Map<string, Map<string, number>>; cuts: Map<string, { n: number; min: number; fades: number[] }>; none: number; held: Map<string, number>; pops: { t: number; from: string; to: string; deg: number; bone: string }[]; popN: number; lastClip: string; lastReq: string; clipAt: number; plays: { t: number; req: string; clip: string }[]; seen: number; tpose: number; stuck: Map<string, number>; prev: string; pos: number[] | null; slide: Map<string, number>; runStill: Map<string, number>; stillFor: number; speed: number; tp: Map<string, number>; sunk: Map<string, number>; trail?: number[][]; }
const bodies: Body[] = []; const byAnim = new Map<any, Body>();
let frame = 0, tSim = 0;
const bareClip = (g: any) => String(g?.name ?? '').replace(/_c\d+$/, '');
const innerPlay = CharacterAnimator.prototype.play as any;
(CharacterAnimator.prototype as any).play = function (name: string, opts: any) {
  const b = byAnim.get(this), before = this.currentGroup, wasPlaying = before?.isPlaying, loop = before?.loopAnimation;
  const at = before && wasPlaying && before.to > before.from ? (this.currentFrame - before.from) / (before.to - before.from) : 1;
  const g = innerPlay.call(this, name, opts);
  if (b && g !== before && before) {
    if (!loop && wasPlaying && at < 0.8) { const k = `${bareClip(before)} -> ${bareClip(g)}`; const c = b.cuts.get(k) ?? { n: 0, min: 1, fades: [] }; c.n++; c.min = Math.min(c.min, at); b.cuts.set(k, c); }
  }
  return g;
};
function watch(spawned: any, role: string, url: string): void {
  if (!spawned?.animator || byAnim.has(spawned.animator)) return;
  const sk = spawned.skeleton; const bones = (sk?.bones ?? []).map((x: any) => ({ name: x.name, node: x.getTransformNode() ?? x, q: null, rest: null }));
  const b: Body = { id: `${role}#${bodies.length}`, role, url, a: spawned.animator, root: spawned.root, bones, asked: new Map(), cuts: new Map(), none: 0, held: new Map(), pops: [], popN: 0, lastClip: '', lastReq: '', clipAt: 0, plays: [], seen: 0, tpose: 0, stuck: new Map(), prev: '', pos: null, slide: new Map(), runStill: new Map(), stillFor: 0, speed: 0, tp: new Map(), sunk: new Map() };
  bodies.push(b); byAnim.set(spawned.animator, b);
  const outer = spawned.animator.play;   // the outermost wrapper a mode calls: the name ASKED for
  spawned.animator.play = function (name: string, opts: any) {
    const before = spawned.animator.currentGroup; const g = outer.call(spawned.animator, name, opts);
    const m = b.asked.get(name) ?? new Map(); b.asked.set(name, m); bump(m, bareClip(g));
    if (g !== before || opts?.restart) b.plays.push({ t: tSim, req: name, clip: bareClip(g) });
    b.lastReq = name; return g;
  };
}
const spawn0 = CharacterLibrary.spawn.bind(CharacterLibrary);
(CharacterLibrary as any).spawn = async (scene: any, url: string, opts: any) => { const r = await spawn0(scene, url, opts); watch(r, String(opts?.role ?? (opts?.tint || opts?.name ? 'opponent' : 'player')), url); return r; };

// ── the stage ──
const engine = new NullEngine({ renderWidth: 1280, renderHeight: 720, textureSize: 256, deterministicLockstep: false, lockstepMaxSteps: 1 } as any);
const DT = 1000 / 60;
const scene = new Scene(engine); scene.metadata = { felModeId: def.modeId, felTier: process.env.TIER ?? 'low' };
const camera = new TargetCamera('cam', new Vector3(0, 3, -8), scene); new HemisphericLight('h', Vector3.Up(), scene);
const hud: Record<string, any> = {}; const answers: { t: number; what: string }[] = []; let ended: any = null;
const sfx0 = (SoundKit as any).play; (SoundKit as any).play = (n: string) => { if (n !== 'uiTick') answers.push({ t: tSim, what: `sfx:${n}` }); }; void sfx0;
const say = (what: string) => (...a: any[]) => { answers.push({ t: tSim, what: `${what}:${String(a.find((x) => typeof x === 'string') ?? '')}` }); return noop; };
const juice: any = new Proxy({}, { get: (_t, k: string) => (['callout', 'scorePop', 'banner', 'impact', 'hitStop'].includes(k) ? say(k) : noop) });
const heroRef: any = { current: null };
const camDirector = new CameraDirector(scene, camera as any, def.camPreset);
let lightsMood: any = null; try { lightsMood = def.mood; } catch { /* a picked venue */ }
const lights: any = new Proxy({ tier: process.env.TIER ?? 'low', mood: lightsMood }, { get: (t: any, k) => (k in t ? t[k] : k === 'flash01' ? 0 : k === 'kicker' || k === 'glow' || k === 'bodyFill' ? null : noop) });
let phase = 'loading';
const input = new InputBus();
const ctx: any = {
  scene, camera, camDirector, input, lights, juice, location: undefined, prqBand: null,
  feel: { shaker: noop, buffer: new InputBuffer(), impact: say('impact'), speedVignette01: () => undefined },
  momentum: new MomentumBus(), heroRef, objectiveRef: { current: null }, groundLock: new GroundLock(scene), agent: {},
  phase: () => phase, highlight: async () => undefined, trackReplay: () => undefined, continuous: false,
  end: (...a: any[]) => { ended = a; }, card: (...a: any[]) => { ended = a; },
  setHud: (u: any) => { for (const [k, v] of Object.entries(u)) { if (hud[k] !== v && typeof v !== 'object' && /banner|score|call|hint|caption|foe|toast|combo|trick|msg|state/i.test(k) && v !== '' && v !== null) answers.push({ t: tSim, what: `hud:${k}=${String(v).slice(0, 60)}` }); hud[k] = v; } },
  stamina: () => undefined, body: () => null, seatCount: () => 1, couch: false,
};
const t0 = Date.now();
await def.load(ctx);
realLog(`${MODE}: loaded in ${Date.now() - t0} ms, ${bodies.length} bodies: ${bodies.map((b) => `${b.role} ${b.url.split('/').pop()}`).join(', ')}`);
startClock();
(engine as any).getDeltaTime = () => DT; (engine as any)._deltaTime = DT;
phase = 'playing'; def.onPlay?.(ctx);

// ── the bot ──
const presses: { t: number; what: string; held: string }[] = [];
const send = (e: any) => { try { def.onInput(ctx, e); } catch (x) { console.error('onInput', x); } };
const BTN = (process.env.BTNS ?? 'A,B,X,Y,L1,R1,LS,RS').split(',') as any[]; const releases: { at: number; f: () => void }[] = [];
let stick = { x: 0, y: 0 }, trig = { L: 0, R: 0 }, nextStick = 0, nextBtn = 0.6, nextTrig = 1.1, nextDpad = 3, nextR = 1.7, bi = 0;
let altAt = 4, altL = false;
function bot(t: number): void {
  // BOT=alt: the sprint's cadence (d-pad left / right every 0.2 s from the gun, one doubled tap in ten, UP near the tape)
  if (process.env.BOT === 'alt') { if (t >= altAt) { if (rnd() > 0.1) altL = !altL; send({ t: 'dpad', dir: altL ? 'left' : 'right', pressed: true }); presses.push({ t, what: `dpad_${altL ? 'left' : 'right'}`, held: '' }); if (hud.hint === 'DIP NOW' || /DIP/i.test(String(hud.banner ?? '') + String(hud.hint ?? ''))) send({ t: 'dpad', dir: 'up', pressed: true }); altAt = t + 0.2; } return; }
  for (const r of releases.filter((x) => x.at <= t)) { r.f(); releases.splice(releases.indexOf(r), 1); }
  if (t >= nextStick) { const r = rnd(); const a = r < 0.45 ? -Math.PI / 2 + (rnd() - 0.5) : rnd() * Math.PI * 2, m = r > 0.85 ? 0 : 0.6 + rnd() * 0.4; stick = { x: Math.cos(a) * m, y: Math.sin(a) * m }; nextStick = t + 0.4 + rnd() * 1.4; send({ t: 'stick', side: 'L', ...stick }); }
  if (t >= nextTrig) { const side = rnd() < 0.7 ? 'R' : 'L'; trig[side as 'L'] = trig[side as 'L'] ? 0 : 1; presses.push({ t, what: `trig${side}${trig[side as 'L']}`, held: '' }); send({ t: 'trigger', side, value: trig[side as 'L'] }); nextTrig = t + 0.5 + rnd() * 1.6; }
  if (t >= nextBtn) { const btn = rnd() < 0.75 ? BTN[Math.floor(rnd() * Math.min(4, BTN.length))] : BTN[bi++ % BTN.length]; const hold = rnd() < 0.55 ? 0.08 : 0.25 + rnd() * 0.7; presses.push({ t, what: btn, held: `${hold.toFixed(2)}s L${trig.L} R${trig.R}` }); send({ t: 'button', btn, pressed: true }); releases.push({ at: t + hold, f: () => send({ t: 'button', btn, pressed: false }) }); nextBtn = t + hold + 0.1 + rnd() * 0.9; }
  if (t >= nextR) { const a = rnd() * Math.PI * 2; send({ t: 'stick', side: 'R', x: Math.cos(a), y: Math.sin(a) }); presses.push({ t, what: 'stickR', held: '' }); releases.push({ at: t + 0.12, f: () => send({ t: 'stick', side: 'R', x: 0, y: 0 }) }); nextR = t + 1 + rnd() * 2.5; }
  if (t >= nextDpad) { const dir = ['up', 'down', 'left', 'right'][Math.floor(rnd() * 4)]; presses.push({ t, what: `dpad_${dir}`, held: '' }); send({ t: 'dpad', dir, pressed: true }); releases.push({ at: t + 0.1, f: () => send({ t: 'dpad', dir, pressed: false }) }); nextDpad = t + 1.5 + rnd() * 3; }
}

const still: { id: string; clip: string; t0: number; t1: number; at: number[]; said: string[] }[] = [];   // …and every stretch of running on the spot
const slides: { id: string; clip: string; req: string; t0: number; t1: number; v: number; from: number[]; to: number[]; said: string[] }[] = [];   // every stretch a body covered ground in a standing clip: who, when, how fast, and what the game had just said
const angle = (a: number[], b: number[]) => 2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]))) * 180 / Math.PI;
const WATCH = /(Hips|Spine|Neck|Head|Arm|ForeArm|UpLeg|Leg)(_c\d+)?$/;
function sample(): void {
  for (const b of bodies) {
    if (b.root?.isDisposed?.() || !b.root?.isEnabled?.() || !b.root.getChildMeshes(false).some((m: any) => m.isEnabled())) {   // (an Adventure rival far off is drawn as an impostor: its body is not on screen)
      for (const x of b.bones) x.q = null; continue; }
    b.seen++;
    const g = b.a.currentGroup, clip = bareClip(g);
    if (!g || !b.a.isPlaying) { b.none++; bump(b.stuck, clip || '(nothing)'); }
    else if (!g.loopAnimation) { /* a one-shot, running */ } else if (Math.abs(g.speedRatio) < 0.01) bump(b.held, clip);
    let worst = 0, wb = '';
    for (const x of b.bones) {
      const q = x.node.rotationQuaternion; if (!q || !WATCH.test(x.name)) continue;
      const now: [number, number, number, number] = [q.x, q.y, q.z, q.w];
      if (x.q) { const d = angle(x.q, now); if (d > worst) { worst = d; wb = x.name; } }
      x.q = now;
    }
    if (clip !== b.lastClip) { b.clipAt = tSim; b.prev = b.lastClip; }
    if (worst > 24) { b.popN++; if (tSim - b.clipAt < 0.12) b.pops.push({ t: +tSim.toFixed(2), from: b.prev, to: clip, deg: Math.round(worst), bone: wb }); }
    b.lastClip = clip;
    const at = b.root.getAbsolutePosition(), here = [at.x, at.y, at.z];
    if (b.pos) {
      // the speed over the last 8 frames (a mob pool moves a body every 4th frame; a jump to a new spot, over 1.5 m in one frame, is no speed)
      const hop = Math.hypot(here[0] - b.pos[0], here[2] - b.pos[2]); const T = (b.trail ??= []); if (hop > 1.5) T.length = 0; T.push(here); if (T.length > 9) T.shift();
      const v = T.length > 4 ? (Math.hypot(here[0] - T[0][0], here[2] - T[0][2]) / (T.length - 1)) * 60 : 0; b.speed = v;
      if (b.speed > 1.2 && v > 0.8 && v < 15 && /idle|stand|guard|ready|stance|_set$|crouch/.test(clip) && !/board_|defend_stance|guard_step/.test(clip)) { bump(b.slide, clip); const L = slides[slides.length - 1]; const e = L && L.id === b.id && tSim - L.t1 < 0.05 ? L : [...slides].reverse().find((x) => x.id === b.id && tSim - x.t1 < 0.05); if (e) { e.t1 = tSim; e.v = Math.max(e.v, +b.speed.toFixed(1)); e.to = here.map((n) => +n.toFixed(1)); } else slides.push({ id: b.id, clip, req: b.lastReq, t0: tSim, t1: tSim, v: +b.speed.toFixed(1), from: here.map((n) => +n.toFixed(1)), to: [], said: answers.filter((a) => a.t > tSim - 0.8).slice(-3).map((a) => a.what.slice(0, 60)) }); }
      if (b.speed < 0.12) b.stillFor++; else b.stillFor = 0;
      if (b.stillFor > 24 && /run|sprint|jog|walk/.test(clip)) { bump(b.runStill, clip); const e = still.find((x) => x.id === b.id && tSim - x.t1 < 0.05); if (e) e.t1 = tSim; else still.push({ id: b.id, clip, t0: tSim, t1: tSim, at: here.map((n) => +n.toFixed(1)), said: answers.filter((a) => a.t > tSim - 2).slice(-3).map((a) => a.what.slice(0, 60)) }); }
    }
    b.pos = here;
    { let low = 9; for (const x of b.bones) if (/(Foot|ToeBase|Leg)(_c\d+)?$/.test(x.name) && !/Up/.test(x.name)) low = Math.min(low, x.node.getAbsolutePosition().y); if (low < at.y - 0.12) bump(b.sunk, clip); }
    const by = (n: string) => b.bones.find((x) => x.name.replace(/_c\d+$/, '') === n)?.node?.getAbsolutePosition?.();
    const lh = by('LeftHand'), rh = by('RightHand'), ls = by('LeftArm'), rs = by('RightArm');
    if (lh && rh && ls && rs) { const sp = Math.hypot(lh.x - rh.x, lh.z - rh.z), arm = Math.hypot(ls.x - rs.x, ls.z - rs.z); if (Math.abs(lh.y - ls.y) < 0.09 && Math.abs(rh.y - rs.y) < 0.09 && sp > arm + 0.95) bump(b.tp, clip || '(nothing)'); }
  }
}

const N = Math.round(Number(SECS) * 60); let updErr = 0; const w0 = process.hrtime.bigint();
for (frame = 0; frame < N; frame++) {
  tSim = frame / 60;
  bot(tSim);
  try { def.update(ctx, DT / 1000); } catch (e) { updErr++; console.error('update', e); if (updErr > 20) break; }
  ctx.momentum.update(DT / 1000);
  try { scene.render(); } catch (e) { console.error('render', e); }
  sample();
  await advance(DT);
  if (ended && process.env.STOP_AT_END) break;
}
const wall = Number(process.hrtime.bigint() - w0) / 1e9;

// ── the report ──
const heroBody = bodies.find((b) => b.root === heroRef.current || heroRef.current?.isDescendantOf?.(b.root) || b.root?.isDescendantOf?.(heroRef.current)) ?? bodies.find((b) => b.role === 'player') ?? bodies[0];
const silent: Record<string, { n: number; answers: Record<string, number> }> = {};
if (heroBody) for (const p of presses) {
  const got = answers.filter((a) => a.t >= p.t && a.t <= p.t + 0.12); if (!got.length) continue;
  if (heroBody.plays.some((x) => x.t >= p.t - 0.02 && x.t <= p.t + 0.3)) continue;
  const k = `${p.what} ${/L1|R1/.test(p.held) ? p.held.replace(/^\S+ /, '') : ''}`.trim(); const e = (silent[k] ??= { n: 0, answers: {} }); e.n++; for (const g of got) e.answers[g.what] = (e.answers[g.what] ?? 0) + 1;
}
const roles: Record<string, any> = {};
for (const b of bodies) {
  const key = b === heroBody ? 'HERO' : b.role; const r = (roles[key] ??= { bodies: 0, urls: new Set(), frames: 0, asked: {}, cuts: {}, noClipFrames: 0, stuck: {}, held: {}, pops: {}, popFrames: 0, slide: {}, runStill: {}, tpose: {}, sunk: {} });
  r.bodies++; r.urls.add(b.url.split('/').pop()); r.frames += b.seen; r.noClipFrames += b.none; r.popFrames += b.popN;
  for (const [n, m] of b.asked) for (const [c, k] of m) { const kk = n === c ? n : `${n} => ${c}`; r.asked[kk] = (r.asked[kk] ?? 0) + k; }
  for (const [k, c] of b.cuts) { const e = (r.cuts[k] ??= { n: 0, min: 1 }); e.n += c.n; e.min = +Math.min(e.min, c.min).toFixed(2); }
  for (const [k, n] of b.stuck) r.stuck[k] = (r.stuck[k] ?? 0) + n; for (const [k, n] of b.held) r.held[k] = (r.held[k] ?? 0) + n;
  for (const [k, n] of b.slide) r.slide[k] = (r.slide[k] ?? 0) + n; for (const [k, n] of b.runStill) r.runStill[k] = (r.runStill[k] ?? 0) + n; for (const [k, n] of b.sunk) r.sunk[k] = (r.sunk[k] ?? 0) + n; for (const [k, n] of b.tp) r.tpose[k] = (r.tpose[k] ?? 0) + n;
  for (const p of b.pops) { const k = `${p.from} -> ${p.to}`; const e = (r.pops[k] ??= { n: 0, deg: 0, bone: '' }); e.n++; if (p.deg > e.deg) { e.deg = p.deg; e.bone = p.bone; } }
}
for (const r of Object.values(roles)) r.urls = [...r.urls];
const led = ledgerFor(scene as any);
const out = { still: still.map((x) => ({ ...x, t0: +x.t0.toFixed(2), t1: +x.t1.toFixed(2) })), slides: slides.map((x) => ({ ...x, t0: +x.t0.toFixed(2), t1: +x.t1.toFixed(2) })), mode: MODE, modeId: def.modeId, secs: +(frame / 60).toFixed(1), wall: +wall.toFixed(1), updErr, ended: ended ? [ended[0], ended[1]] : null, roles, stoodIn: Object.fromEntries(led.stoodIn), refused: Object.fromEntries(led.refused), missing: Object.fromEntries(logs.missing), registered: [...led.registered].sort(), silent, errors: Object.fromEntries([...logs.errors].slice(0, 40)), missingFiles: [...missingFiles].slice(0, 40) };
if (OUT) writeFileSync(OUT, JSON.stringify(out, null, 1));
realLog(JSON.stringify({ ...out, registered: out.registered.length }, null, 1).slice(0, OUT ? 1500 : 30000));
stopClock(); process.exit(0);
}
void main().catch((e) => { process.stderr.write(`${e?.stack ?? e}\n`); process.exit(1); });
