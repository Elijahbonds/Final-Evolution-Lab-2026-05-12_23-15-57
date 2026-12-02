// lane/arena-calls, phase 3 (owner 2026-12-01, physics hands: "Turn on, then add arms"): the block, steal and foul rates over many
// simulated possessions, the arms off (0), on (1: the ball and the bodies) and on the ball only (2), everything else at the shipped defaults (hands, fouls and knockdowns ON).
//   - the hoops 3v3 with the headless suite's scripted player in the human's body (scripts/physics-arena-tests.ts I), SEEDS seeds x MIN
//     minutes each ('3v3'), and with all six bodies on the rules ('3v3ai': arena3v3Autoplay). finding: with the arms off the all-AI
//     game degenerates — a loose ball rolling on the floor (centre 0.12 m) cannot be picked up by anyone (the catch needs it 0.3 m up
//     or within 0.62 m of the chest), and the pack chases it out of bounds — so '3v3' is the fair comparison;
//   - the hoops 1v1 with the headless suite's scripted player (scripts/physics-arena-tests.ts F) against the rival, the same seeds.
// Rates are per 100 possessions (a possession starts at each check, and at each change of the ball's side while the play is live).
//   npx tsx scripts/probes/arena-calls/arms-rates.ts            (SEEDS=8 MIN=4; OUT=<file.json> writes the table)
// Node, NullEngine, the real Havok WASM; no characters (their loads fail in node and the modes play without them).

import fs from 'node:fs';
import { makeWorld, type B as BType } from '../physics-arena/harness';

const SEEDS = Number(process.env.SEEDS ?? 8), MIN = Number(process.env.MIN ?? 4);

type Row = { oob: number; stalls: number; poss: number; steals: number; blocks: number; blocksByHand: number; blocksByArm: number; fouls: number; foulsBy: Record<string, number>; knockdowns: number; lostHandles: number; shots: number; makes: number; homeShots: number; homeMakes: number; limbHits: number; bodyHits: number; physMs: number; frames: number };
const empty = (): Row => ({ oob: 0, stalls: 0, poss: 0, steals: 0, blocks: 0, blocksByHand: 0, blocksByArm: 0, fouls: 0, foulsBy: {}, knockdowns: 0, lostHandles: 0, shots: 0, makes: 0, homeShots: 0, homeMakes: 0, limbHits: 0, bodyHits: 0, physMs: 0, frames: 0 });
function add(r: Row, st: { steals: number; blocksByHand: number; blocksByArm?: number; fouls: Record<string, number>; knockdowns: number; lostHandles: number; limbHits?: number; bodyHits: number }, shots: number, makes: number): void {
  r.steals += st.steals; r.blocksByHand += st.blocksByHand; r.blocksByArm += st.blocksByArm ?? 0; r.blocks += st.blocksByHand + (st.blocksByArm ?? 0);
  for (const [k, v] of Object.entries(st.fouls)) { r.foulsBy[k] = (r.foulsBy[k] ?? 0) + v; r.fouls += v; }
  r.knockdowns += st.knockdowns; r.lostHandles += st.lostHandles; r.limbHits += st.limbHits ?? 0; r.bodyHits += st.bodyHits; r.shots += shots; r.makes += makes;
}

function shims(): void {
  process.on('unhandledRejection', () => {});
  const g = globalThis as unknown as { OffscreenCanvas?: unknown };
  if (!g.OffscreenCanvas) {
    const ctx2d = () => new Proxy({} as Record<string | symbol, unknown>, { get: (t, k) => (k in t ? t[k] : () => ({})), set: (t, k, v) => { t[k] = v; return true; } });
    g.OffscreenCanvas = class { width: number; height: number; constructor(w: number, h: number) { this.width = w; this.height = h; } getContext() { return ctx2d(); } };
  }
  // quiet the characters' load failures (node has no fetch for the models)
  const warn = console.warn; console.warn = (...a: unknown[]) => { if (!/FEL-KIT|FEL-MESHY/.test(String(a[0]))) warn(...a); };
  const log = console.log; console.log = (...a: unknown[]) => { if (!/FEL-KIT|FEL-MESHY|BJS -/.test(String(a[0]))) log(...a); };
}

function scene(B: BType) {
  const engine = new B.NullEngine(); engine.getDeltaTime = () => 1000 / 60;
  const sc = new B.Scene(engine);
  const camera = new B.UniversalCamera('cam', new B.Vector3(0, 3, 12), sc);
  const hud: Record<string, unknown> = {};
  const dir = { mode: 'follow', suspended: false, stickWorldLatched: (x: number, y: number) => new B.Vector3(x, 0, -y), look: () => {}, update: () => {}, snapTo: () => {}, forwardFlatToRef: (o: InstanceType<BType['Vector3']>) => o.set(0, 0, -1) };
  const ctx = { scene: sc, camera, camDirector: dir, heroRef: { current: null }, objectiveRef: { current: null }, setHud: (u: Record<string, unknown>) => Object.assign(hud, u), card: () => {} } as never;
  return { engine, sc, hud, ctx };
}

/** Count possession starts: each check that goes live, and each change of side while live. */
function possCounter(hud: Record<string, unknown>) {
  let phase = '', side = '', n = 0;
  return { tick() { const p = String(hud.arenaPhase ?? ''), s = String(hud.arenaPoss ?? ''); if ((p === 'live' && phase !== 'live') || (p === 'live' && phase === 'live' && s !== side)) n++; phase = p; side = s; }, get n() { return n; } };
}

async function threes(B: BType, seed: number, allAi: boolean): Promise<Row> {
  const { PhysicsArena3v3Mode, arena3v3Stats, arena3v3Autoplay } = await import('../../../lib/babylon/modes/PhysicsArena3v3Mode');
  const { engine, sc, hud, ctx } = scene(B);
  await PhysicsArena3v3Mode.load(ctx);
  arena3v3Autoplay(sc, seed, allAi);
  const pc = possCounter(hud);
  const r = empty();
  const ball = sc.getMeshByName('ball')!, me = sc.getTransformNodeByName('arena3v3_body_0')!;
  let xDownAt = -1;
  for (let f = 0; f < 60 * 60 * MIN; f++) {
    if (!allAi) {
      // the suite's scripted player (scripts/physics-arena-tests.ts threes()): into range and shoot, half the time a pass; off the
      // ball toward it; on their ball 1.5 m off his man toward the ring; calls for it now and then; passes the check
      const t = f / 60, d = Math.hypot(me.position.x, me.position.z + 0.6);
      const mine = Math.hypot(ball.position.x - me.position.x, ball.position.z - me.position.z) < 0.9 && hud.arenaPoss === 'home';
      if (f % 6 === 0 && xDownAt < 0) {
        const man = sc.getTransformNodeByName('arena3v3_body_3')!.position, mr = Math.hypot(man.x, man.z + 0.6) || 1;
        const theirs = hud.arenaPoss === 'away';
        const gx = mine ? (d > 5.0 ? 0 : me.position.x * 2) : theirs ? man.x - (man.x / mr) * 1.5 : ball.position.x;
        const gz = mine ? (d > 5.0 ? -0.6 : me.position.z * 2) : theirs ? man.z - ((man.z + 0.6) / mr) * 1.5 : ball.position.z;
        const dx = gx - me.position.x, dz = gz - me.position.z, n = Math.hypot(dx, dz) || 1;
        PhysicsArena3v3Mode.onInput(ctx, { t: 'stick', side: 'L', x: n < 0.3 ? 0 : dx / n, y: n < 0.3 ? 0 : -dz / n });
        if (!mine && !theirs && f % 240 === 0) PhysicsArena3v3Mode.onInput(ctx, { t: 'button', btn: 'Y', pressed: true });
      }
      if (mine && hud.arenaPhase === 'live' && d > 2.5 && d < 5.5 && xDownAt < 0 && f % 60 === 0) {
        if ((f + seed * 60) % 120 === 0) PhysicsArena3v3Mode.onInput(ctx, { t: 'button', btn: 'B', pressed: true });
        else { PhysicsArena3v3Mode.onInput(ctx, { t: 'button', btn: 'X', pressed: true }); xDownAt = t; }
      }
      if (xDownAt >= 0 && t - xDownAt > 0.46) { PhysicsArena3v3Mode.onInput(ctx, { t: 'button', btn: 'X', pressed: false }); xDownAt = -1; }
      if (hud.arenaPhase === 'check' && f % 60 === 0) PhysicsArena3v3Mode.onInput(ctx, { t: 'button', btn: 'B', pressed: true });
    }
    const t0 = performance.now();
    PhysicsArena3v3Mode.update(ctx, 1 / 60);
    r.physMs += performance.now() - t0; r.frames++;
    pc.tick();
  }
  const st = arena3v3Stats(sc)!;
  add(r, st, st.shots.home + st.shots.away, st.makes.home + st.makes.away);
  r.homeShots = st.shots.home; r.homeMakes = st.makes.home;   // owner-calls-2: the human's side alone (additive)
  r.oob = st.outOfBounds; r.stalls = st.stalls;
  r.poss = pc.n;
  sc.dispose(); engine.dispose();
  return r;
}

/** The 1v1 with the headless suite's scripted player (F's: shoots at the top of the jump from 2.5–5.5 m, defends 1.5 m off). */
async function ones(B: BType, seed: number): Promise<Row> {
  const { PhysicsArenaMode, arenaStats, arenaReseed } = await import('../../../lib/babylon/modes/PhysicsArenaMode');
  const { engine, sc, hud, ctx } = scene(B);
  await PhysicsArenaMode.load(ctx);
  PhysicsArenaMode.onPlay?.(ctx);
  arenaReseed(sc, seed);
  const ball = sc.getMeshByName('ball')!;
  const pc = possCounter(hud);
  const r = empty();
  let xDownAt = -1;
  for (let f = 0; f < 60 * 60 * MIN; f++) {
    const t = f / 60;
    const meNode = sc.getTransformNodeByName('arena_me_body')!, meAt = meNode.position;
    const fromRim = Math.hypot(meAt.x, meAt.z + 0.6);
    // the shot's timing varies a little with the seed (a player is not a metronome)
    const hold = 0.46 + ((seed * 37 + f) % 7 - 3) * 0.004;
    if (hud.arenaPoss === 'me' && hud.arenaPhase === 'live' && xDownAt < 0 && f % 90 === 0 && fromRim > 2.5 && fromRim < 5.5) { PhysicsArenaMode.onInput(ctx, { t: 'button', btn: 'X', pressed: true }); xDownAt = t; }
    if (xDownAt >= 0 && t - xDownAt > hold) { PhysicsArenaMode.onInput(ctx, { t: 'button', btn: 'X', pressed: false }); xDownAt = -1; }
    if (hud.arenaPhase === 'live' && xDownAt < 0 && f % 6 === 0) {
      const foeAt = sc.getTransformNodeByName('arena_foe_body')!.position;
      const fr = Math.hypot(foeAt.x, foeAt.z + 0.6) || 1;
      const goal = hud.arenaPoss === 'foe' ? { x: foeAt.x - (foeAt.x / fr) * 1.5, z: foeAt.z - ((foeAt.z + 0.6) / fr) * 1.5 } : { x: ball.position.x, z: ball.position.z };
      const dx = goal.x - meAt.x, dz = goal.z - meAt.z, d = Math.hypot(dx, dz);
      const mine = hud.arenaPoss === 'me' && d < 0.9;
      const out = mine && fromRim < 3.2 ? { x: meAt.x / (fromRim || 1), z: (meAt.z + 0.6) / (fromRim || 1) } : mine && fromRim > 5.0 ? { x: -meAt.x / fromRim, z: -(meAt.z + 0.6) / fromRim } : null;
      const sx = out ? out.x : mine || d < 0.3 ? 0 : dx / d, sz = out ? out.z : mine || d < 0.3 ? 0 : dz / d;
      PhysicsArenaMode.onInput(ctx, { t: 'stick', side: 'L', x: sx, y: -sz });
    }
    if (hud.arenaPoss === 'foe' && hud.arenaPhase === 'check' && f % 60 === 0) PhysicsArenaMode.onInput(ctx, { t: 'button', btn: 'B', pressed: true });
    const t0 = performance.now();
    PhysicsArenaMode.update(ctx, 1 / 60);
    r.physMs += performance.now() - t0; r.frames++;
    pc.tick();
  }
  const st = arenaStats(sc)!;
  add(r, st, st.shots.me + st.shots.foe, st.makes.me + st.makes.foe);
  r.homeShots = st.shots.me; r.homeMakes = st.makes.me;   // owner-calls-2: the human's side alone (additive)
  r.poss = pc.n;
  sc.dispose(); engine.dispose();
  return r;
}

const per100 = (x: number, poss: number) => (100 * x) / Math.max(1, poss);
function line(tag: string, r: Row): string {
  return `${tag.padEnd(16)} poss ${String(r.poss).padStart(4)} | steals ${per100(r.steals, r.poss).toFixed(1).padStart(5)} | blocks ${per100(r.blocks, r.poss).toFixed(1).padStart(5)} (hand ${r.blocksByHand}, arm ${r.blocksByArm}) | fouls ${per100(r.fouls, r.poss).toFixed(1).padStart(5)} ${JSON.stringify(r.foulsBy)} | knockdowns ${per100(r.knockdowns, r.poss).toFixed(1)} | lost handles ${per100(r.lostHandles, r.poss).toFixed(1)} | FG ${r.makes}/${r.shots} (the human's side ${r.homeMakes}/${r.homeShots}) | arm-first meetings ${r.limbHits} of ${r.bodyHits} | out of bounds ${r.oob}, stalls ${r.stalls} | ${(r.physMs / Math.max(1, r.frames)).toFixed(3)} ms/frame`;
}

async function main() {
  const w = await makeWorld(); const B = w.B; w.dispose();
  shims();
  const { setFeelUser, setFeelSession, setFeelOverride, resetAllFeelOverrides } = await import('../../../lib/feel-panel/feel');
  setFeelUser(true); setFeelSession(null);
  const out: Record<string, { total: Row; perSeed: Row[] }> = {};
  for (const mode of (process.env.MODES ?? '3v3,1v1,3v3ai').split(',')) {
    for (const arms of (process.env.ARMS ?? '0,1,2').split(',').map(Number)) {
      resetAllFeelOverrides();
      setFeelOverride('arena.physicsArms', arms);
      if (process.env.HANDS === '0') setFeelOverride('arena.physicsHands', 0);
      // phase 4's A/B: GATHER=0 measures the catch before the floor gather; FOULS_V2=0/1 the loose-ball rule
      if (process.env.GATHER) setFeelOverride('arena.floorGather', Number(process.env.GATHER));
      if (process.env.LOOSE) setFeelOverride('arena.looseBallFair', Number(process.env.LOOSE));
      const total = empty(), perSeed: Row[] = [];
      for (let s = 1; s <= SEEDS; s++) {
        const r = mode === '1v1' ? await ones(B, 2000 + s) : await threes(B, 1000 + s, mode === '3v3ai');
        perSeed.push(r);
        total.poss += r.poss; total.steals += r.steals; total.blocks += r.blocks; total.blocksByHand += r.blocksByHand; total.blocksByArm += r.blocksByArm;
        total.fouls += r.fouls; for (const [k, v] of Object.entries(r.foulsBy)) total.foulsBy[k] = (total.foulsBy[k] ?? 0) + v;
        total.knockdowns += r.knockdowns; total.lostHandles += r.lostHandles; total.shots += r.shots; total.makes += r.makes; total.homeShots += r.homeShots; total.homeMakes += r.homeMakes; total.limbHits += r.limbHits; total.bodyHits += r.bodyHits;
        total.physMs += r.physMs; total.frames += r.frames; total.oob += r.oob; total.stalls += r.stalls;
      }
      const tag = `${mode} arms ${['OFF', 'ON', 'BALL'][arms]}`;
      out[tag] = { total, perSeed };
      console.log(line(tag, total));
      console.log(`   per seed (steals / blocks / fouls per 100): ${perSeed.map((r) => `${per100(r.steals, r.poss).toFixed(0)}/${per100(r.blocks, r.poss).toFixed(0)}/${per100(r.fouls, r.poss).toFixed(0)}`).join('  ')}`);
      console.log(`   per seed, the human's side made / shot: ${perSeed.map((r) => `${r.homeMakes}/${r.homeShots}`).join('  ')}`);
    }
  }
  resetAllFeelOverrides();
  if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(out, null, 1));
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
