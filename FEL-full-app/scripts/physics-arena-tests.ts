#!/usr/bin/env -S npx tsx
/**
 * scripts/physics-arena-tests.ts — the Physics Arena's physics, proven headless on the real Havok WASM (lane/physics-arena,
 * owner 2026-11-23: "a live physics play arena for the sport modes"; docs/PHYSICS-ARENA-PLAN.md §5).
 *
 *   A. The ball bounces like a basketball: dropped from 1.80 m (its bottom), its top comes back to 1.20–1.40 m (the rule book's
 *      inflation test).
 *   B. Same inputs, same world: ten shots in two fresh worlds end bit-for-bit the same (the fixed step; what online mirroring needs).
 *   C. The release decides, through the physics: a GOOD release (within 25 ms of the top of the jump) makes clearly more than a
 *      BAD one (100–160 ms early or late), over 20 spots (2.5–7 m, corner to corner), three seeds.
 *   D. The basket is the ball through the hoop: the scoreboard's sensor, read at 60 Hz as the mode reads it, agrees with an
 *      independent label taken from the whole path at the physics step.
 *   E. Nothing tunnels: fast balls at the glass, the iron, the floor and a body never pass through (the swept path is checked
 *      between steps, not just at them).
 *   F. The live mode's own loop (PhysicsArenaMode on a NullEngine scene, no characters): three minutes of the rival against a
 *      player who shoots at the top of his jump. The check passes go and come, both sides shoot, the score moves, the ball never
 *      leaves the world, nothing throws.
 *   H. Phase 4, dunks at the rim: a run at the ring that leaves from 1.75 m and jams the ball once it is over the ring goes through
 *      far more often than the same run let go 0.2 s after the press (the ball still under the ring: the push meets the iron).
 *   I. 3v3 on the same core (PhysicsArena3v3Mode): three minutes headless — passes fly and are caught (or picked off by a body in
 *      the lane), both teams score through the hoop, nothing throws.
 *   J. Physics hands (arena.physicsHands, OFF by default): with the knob on, the same 3v3 minutes run with twelve hand bodies;
 *      hands touch the ball (a block or a poke happens by contact), and the step cost stays small (node; the phone is the rig's).
 *   K. Knockdowns and fouls (arena.knockdowns, arena.fouls, both OFF by default): Havok reports the bodies meeting at their real
 *      closing speed; a sprint with the ball into a set defender knocks him down and is a charge with the knobs on, and is only a
 *      push with them off; a jog into him is only a push either way; and the 1v1 and the 3v3 still play three minutes each
 *      with both knobs on (the counts are printed: how often the game stops for contact).
 *   S. Soccer (plan §9, arena.soccer): a struck ball curls with side spin and flies straight without; drag slows a hard shot; a
 *      rolling ball stops; 30 m/s shots at the posts and the bar never pass through them; the goal sensor (swept, the whole ball over
 *      the line) agrees with an independent label from the ball's resting place; in the live mode a clean strike from 12 m scores
 *      clearly more than one off the foot's sweet spot; three minutes of the live 1v1 run and both sides score.
 *      Slice 2 (arena.soccer3v3): the keeper's saves are contact (the same 12 m strikes score clearly less with him in goal than
 *      with him stood aside, and the corners still beat him), and three minutes of the 3v3 run with both sides attacking (shots on
 *      target from each end), passes reaching team-mates, keepers saving and the ball seldom dead.
 *   T. The owner's switch flips (2026-12-01: arena.teamRings, physicsHands, fouls, knockdowns, setV1, soccerApron ON; soccer3v3
 *      stays OFF): at the SHIPPED defaults (no feel override) each one takes effect in the live modes — the hands' bodies, the rings,
 *      the set's apron, the soccer apron, the sprint-into-a-set-defender charge and knockdown — and at 0 each restores the look and
 *      play before it exactly (nothing mounted, only a push).
 *   U. Physics arms (owner 2026-12-01: "then add arms"; arena.physicsArms, OFF — measured, scripts/probes/arena-calls/arms-rates.ts):
 *      each arm is two capsules on the chain from the shoulder to the physics hand; a ball dropped on a forearm held out is turned by
 *      it (a contact read as the arm's); with setting 1 a body running into an arm held out is the pair's contact before the torsos
 *      meet, with 2 the arm lets the body through; the 1v1 and the 3v3 mount 8 and 24 arm bodies and play a minute without a throw.
 *   V. A loose ball on the floor can be gathered (arena.floorGather, phase 4: a bug fix, ON): a ball rolled along the floor to a
 *      body's feet is his with the fix and nobody's without it; an all-AI 3v3 (all six bodies on the rules) plays real possessions
 *      with it (shots, makes) where without it the pack chases rolling balls out of bounds.
 *   G. Phase 3, the three-point contest: from the five racks (7.05–7.15 m) a good release still makes clearly more than a bad one,
 *      and the contest mode's own loop runs a whole contest headless (25 balls, the clock, the final).
 *
 * Run: npx tsx scripts/physics-arena-tests.ts
 */

import { makeSoccerWorld, makeWorld, runShot, spots } from './probes/physics-arena/harness';
import { GOAL, PITCH, SOCCER_BALL, goalCrossing, goalFrame, goalLineZ, inGoalNet } from '../lib/babylon/arena/soccerGeometry';
import { seeded } from '../lib/babylon/arena/shotModel';
import { BALL_R, RIM_TUBE_R, ARENA_RIM, ARENA_RIM_RADIUS, boardBox, type P3 } from '../lib/babylon/arena/hoopGeometry';
import { rebuildArenaScore } from '../lib/sessions/arenaScore';

/** The cards a live mode handed its page (ctx.card: a finished game with its play log). */
type Card = { outcome: string; score: number; stats: Record<string, number>; detail: { arena?: unknown; opponentScore?: number; won?: boolean } };
/** Every card the game handed over must be what the SERVER rebuilds from its own log (an honest game is never refused), on the
 *  game's own clock as the run's duration (the server's is longer: it also counts the load). */
function cardsRebuild(tag: string, mode: string, cards: Card[], simSec: number): void {
  const results = cards.map((c) => ({ c, r: rebuildArenaScore(mode, c.detail.arena, { durationMs: simSec * 1000, sentScore: c.score, sentOpponent: c.detail.opponentScore }) }));
  console.log(`     ${tag}games handed to the page: ${cards.length}${results.map(({ c, r }) => ` [${c.outcome} ${c.score}${c.detail.opponentScore !== undefined ? `–${c.detail.opponentScore}` : ''} → ${r.ok ? `server ${r.score}${r.ok && mode !== 'arenaThreePoint' ? `–${r.opponentScore}${r.won ? ' won' : ''}` : ''}` : `REFUSED ${r.detail}`}]`).join('')}`);
  ok(`${tag}every finished game's play log rebuilds on the server to the score the game showed (${cards.length})`, results.every(({ c, r }) => r.ok && r.score === c.score && (mode === 'arenaThreePoint' || (r.ok && r.opponentScore === c.detail.opponentScore && r.won === (c.outcome === 'WIN')))));
}

let pass = 0, fail = 0;
const ok = (n: string, c: boolean, extra = '') => {
  c ? pass++ : fail++;
  console.log(`  ${c ? 'ok  ' : 'FAIL'} ${n}${c ? '' : ' ' + extra}`);
};

async function main() {
  // a probe's shortcut (not used by ci-suite): PA_ONLY=contact3v3 runs only the 3v3 with the contact knobs on
  if (process.env.PA_ONLY === 'soccer') { const w0 = await makeWorld(); w0.dispose(); nodeShims(); await soccerPhysics(); await soccerLive(w0.B); console.log(`\nphysics-arena (soccer only): ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); }
  if (process.env.PA_ONLY === 'soccer3v3') { const w0 = await makeWorld(); w0.dispose(); nodeShims(); await soccer3v3(w0.B); console.log(`\nphysics-arena (soccer3v3 only): ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); }
  if (process.env.PA_ONLY === 'live') { const w0 = await makeWorld(); w0.dispose(); nodeShims(); await liveLoop(w0.B, process.env.PA_CONTACT === '1', process.env.PA_HANDS ? process.env.PA_HANDS === '1' : null); console.log(`\nphysics-arena (live only): ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); }
  if (process.env.PA_ONLY === 'arms') { const w0 = await makeWorld(); w0.dispose(); nodeShims(); await arms(w0.B); console.log(`\nphysics-arena (arms only): ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); }
  if (process.env.PA_ONLY === 'gather') { const w0 = await makeWorld(); w0.dispose(); nodeShims(); await floorGather(w0.B); console.log(`\nphysics-arena (gather only): ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); }
  if (process.env.PA_ONLY === 'switches') { const w0 = await makeWorld(); w0.dispose(); nodeShims(); await ownerSwitches(w0.B); console.log(`\nphysics-arena (switches only): ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); }
  if (process.env.PA_ONLY === 'contact3v3') { const w0 = await makeWorld(); w0.dispose(); nodeShims(); await threes(w0.B, process.env.PA_HANDS === '1', true); console.log(`\nphysics-arena (contact3v3 only): ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); }
  const { B, world, dispose } = await makeWorld();
  const h = 1 / 120;

  console.log('\nA. the bounce');
  world.ball.teleport({ x: 3, y: 1.8 + BALL_R, z: 6 });
  let peak = 0, bounced = false, lastY = world.ball.pos.y;
  for (let i = 0; i < 240; i++) {
    world.step(h);
    const y = world.ball.pos.y;
    if (!bounced && y > lastY && y < 0.5) bounced = true;
    if (bounced) { if (y > peak) peak = y; if (y < peak - 0.05) break; }
    lastY = y;
  }
  const top = peak + BALL_R;
  ok(`a 1.80 m drop comes back to ${top.toFixed(2)} m (rule book 1.20–1.40)`, top >= 1.2 && top <= 1.4);

  console.log('\nB. determinism');
  const runTen = async () => {
    const w2 = await makeWorld();
    const rng = seeded(77);
    const out: string[] = [];
    for (const feet of spots().slice(0, 10)) {
      const r = runShot(w2.world, { feet, offsetSec: (rng.next() - 0.5) * 0.2 }, rng.normal, 2);
      const p = r.path[r.path.length - 1];
      out.push(`${r.made}:${p.x}:${p.y}:${p.z}`);
    }
    w2.dispose();
    return out.join('|');
  };
  const d1 = await runTen(), d2 = await runTen();
  ok('ten shots in two fresh worlds end bit-for-bit the same', d1 === d2);

  console.log('\nC. the release decides (through the physics)');
  let gAll = 0, bAll = 0, nAll = 0, agree = 0, agreeStep = 0, total = 0;
  const perSeed: string[] = [];
  for (const seed of [1, 2, 3]) {
    const rng = seeded(1000 + seed);
    let g = 0, b = 0, n = 0;
    for (const feet of spots()) {
      const good = (rng.next() * 2 - 1) * 0.025;
      const bad = (rng.next() < 0.5 ? -1 : 1) * (0.1 + rng.next() * 0.06);
      const rg = runShot(world, { feet, offsetSec: good }, rng.normal, 2.2);
      const rb = runShot(world, { feet, offsetSec: bad }, rng.normal, 2.2);
      g += +rg.made; b += +rb.made; n++;
      for (const r of [rg, rb]) { total++; if (r.frameSensorMade === r.label) agree++; if (r.made === r.label) agreeStep++; }
    }
    perSeed.push(`seed ${seed}: good ${g}/${n}, bad ${b}/${n}`);
    gAll += g; bAll += b; nAll += n;
  }
  for (const l of perSeed) console.log(`     ${l}`);
  const gp = (100 * gAll) / nAll, bp = (100 * bAll) / nAll;
  ok(`a good release makes ${gp.toFixed(0)}% (≥ 55%)`, gp >= 55);
  ok(`a bad release makes ${bp.toFixed(0)}% (≤ 25%)`, bp <= 25);
  ok(`the gap is ${(gp - bp).toFixed(0)} points (≥ 40)`, gp - bp >= 40);

  console.log('\nD. the basket is the ball through the hoop');
  ok(`the 60 Hz sensor agrees with the path label on ${agree}/${total} shots (≥ 98%)`, agree / total >= 0.98);
  ok(`the per-step sensor agrees on ${agreeStep}/${total} (≥ 98%)`, agreeStep / total >= 0.98);

  console.log('\nE. nothing tunnels');
  const rng = seeded(4242);
  const seg = (a: P3, b: P3, k: number): P3 => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k });
  const fly = (from: P3, vel: P3, steps: number, each: (a: P3, b: P3) => void) => {
    world.ball.teleport(from);
    world.ball.launch(vel);
    let prev = { ...from };
    for (let i = 0; i < steps; i++) {
      world.step(h);
      const now = { x: world.ball.pos.x, y: world.ball.pos.y, z: world.ball.pos.z };
      each(prev, now);
      prev = now;
    }
  };
  // the glass: thrown at it from in front, never found behind its back face inside its outline
  const bb = boardBox();
  const back = bb.centre.z - bb.half.z;
  let behind = 0, glassMax = 0;
  for (let i = 0; i < 60; i++) {
    const speed = 6 + rng.next() * 24;
    glassMax = Math.max(glassMax, speed);
    const target = { x: (rng.next() - 0.5) * bb.half.x * 1.6, y: bb.centre.y + (rng.next() - 0.5) * bb.half.y * 1.6, z: bb.centre.z };
    const from = { x: target.x + (rng.next() - 0.5) * 3, y: target.y + (rng.next() - 0.5) * 1.5, z: target.z + 2.5 };
    const d = Math.hypot(target.x - from.x, target.y - from.y, target.z - from.z);
    const vel = { x: ((target.x - from.x) / d) * speed, y: ((target.y - from.y) / d) * speed, z: ((target.z - from.z) / d) * speed };
    let hit = false;
    fly(from, vel, 60, (a, b) => {
      for (let k = 0; k <= 8; k++) {
        const p = seg(a, b, k / 8);
        if (p.z < back - 0.001 && Math.abs(p.x - bb.centre.x) < bb.half.x - BALL_R && Math.abs(p.y - bb.centre.y) < bb.half.y - BALL_R) hit = true;
      }
    });
    if (hit) behind++;
  }
  ok(`60 throws at the glass up to ${glassMax.toFixed(0)} m/s: ${behind} went through`, behind === 0);
  // the iron: thrown at points on the ring, the swept centre never comes inside the iron's reach by more than 3 cm
  const ringR = ARENA_RIM_RADIUS + RIM_TUBE_R;
  const toIron = (p: P3) => {
    const rx = p.x - ARENA_RIM.x, rz = p.z - ARENA_RIM.z, rr = Math.hypot(rx, rz);
    return Math.hypot(rr - ringR, p.y - ARENA_RIM.y);
  };
  let worstPen = 0, ironMax = 0;
  for (let i = 0; i < 80; i++) {
    const speed = 6 + rng.next() * 19;
    ironMax = Math.max(ironMax, speed);
    const a = rng.next() * Math.PI * 2;
    const target = { x: ARENA_RIM.x + Math.cos(a) * ringR, y: ARENA_RIM.y, z: ARENA_RIM.z + Math.sin(a) * ringR };
    const dir = { x: rng.next() - 0.5, y: rng.next() * 0.8 + 0.1, z: rng.next() - 0.5 };
    const dl = Math.hypot(dir.x, dir.y, dir.z);
    const from = { x: target.x + (dir.x / dl) * 1.5, y: target.y + (dir.y / dl) * 1.5, z: target.z + (dir.z / dl) * 1.5 };
    const vel = { x: (-dir.x / dl) * speed, y: (-dir.y / dl) * speed, z: (-dir.z / dl) * speed };
    fly(from, vel, 50, (p0, p1) => {
      for (let k = 0; k <= 8; k++) worstPen = Math.max(worstPen, BALL_R + RIM_TUBE_R - toIron(seg(p0, p1, k / 8)));
    });
  }
  ok(`80 throws at the iron up to ${ironMax.toFixed(0)} m/s: deepest overlap ${(worstPen * 100).toFixed(1)} cm (≤ 3 cm)`, worstPen <= 0.03);
  // the floor: slammed down at 30 m/s
  let lowest = Infinity;
  fly({ x: 2, y: 3, z: 5 }, { x: 1, y: -30, z: 0.5 }, 60, (_a, b) => { lowest = Math.min(lowest, b.y); });
  ok(`a 30 m/s slam never sinks into the floor (lowest centre ${lowest.toFixed(3)} m, radius ${BALL_R})`, lowest >= BALL_R - 0.02);
  // a body: a capsule stood at (4, 0, 8), the ball fired at its chest at 25 m/s from 2 m away
  const node = new B.TransformNode('test_body', world.scene);
  node.position.set(4, 0, 8);
  const pl = world.addPlayer('test', node);
  for (let i = 0; i < 4; i++) world.step(h);
  let bodyWorst = 0;
  fly({ x: 4, y: 1.3, z: 10 }, { x: 0, y: 0, z: -25 }, 40, (a, b) => {
    for (let k = 0; k <= 8; k++) {
      const p = seg(a, b, k / 8);
      const ax = pl.pos.x, az = pl.pos.z;
      const yClamp = Math.min(pl.pos.y + pl.height - pl.radius, Math.max(pl.pos.y + pl.radius, p.y));
      const dist = Math.hypot(p.x - ax, p.y - yClamp, p.z - az);
      bodyWorst = Math.max(bodyWorst, pl.radius + BALL_R - dist);
    }
  });
  ok(`a 25 m/s ball at a body's chest: deepest overlap ${(bodyWorst * 100).toFixed(1)} cm (≤ 3 cm)`, bodyWorst <= 0.03);
  ok(`…and it came back off the body (ball z ${world.ball.pos.z.toFixed(2)} > body z ${pl.pos.z.toFixed(2)})`, world.ball.pos.z > pl.pos.z);

  dispose();

  console.log('\nF. the live mode, headless');
  await liveLoop(B);

  console.log('\nG. the three-point contest');
  await threePoint(B);

  console.log('\nH. dunks: the iron decides');
  await dunks(B);

  console.log('\nI. 3v3 on the same core');
  const off = await threes(B, false);
  console.log('\nJ. physics hands (arena.physicsHands 1; ON since the owner\'s 2026-12-01 pick)');
  const on = await threes(B, true);
  console.log(`     node physics a frame: hands off ${off.toFixed(3)} ms, on ${on.toFixed(3)} ms`);

  console.log('\nK. knockdowns and fouls (arena.knockdowns / arena.fouls 1; ON since the owner\'s 2026-12-01 pick)');
  await contactDirected(B);
  await liveLoop(B, true, null);   // the shipped 1v1: hands, knockdowns and fouls all ON
  await threes(B, false, true);
  // owner-calls-2 (owner 2026-12-01, round 2: the arms ship at 2, the ball only). The suite's one fixed 3-minute game was written with
  // the arms off: it runs here as it was (the arms pinned at 0), every assertion unchanged. With the shipped arms the same fixed game
  // runs every assertion too, except one: its human side shoots 0/3 (0/5 over four minutes; the rival's arms now block by contact), so
  // "both teams scored" is read over it and two reseeded games (the first seed in order, 1002, and 1007, the seed that stood still in the
  // check before arena.checkResetSec). Measured over 24 seeds x 4 minutes (scripts/probes/arena-calls/arms-rates.ts) the human side
  // makes 41.7 % against 45.6 % (1v1) and 40.5 % against 46.5 % (3v3), inside the noise; a zero-make game happens with the arms off too.
  await threes(B, true, true, { arms: 0 });     // the shipped 3v3 before round 2: hands, knockdowns and fouls ON, no arms
  const tally = { home: 0, away: 0, games: [] as string[] };
  await threes(B, true, true, { tally });        // the shipped 3v3: and the arms on the ball
  for (const seed of [1002, 1007]) await threes(B, true, true, { seed, tally, light: true });
  console.log(`     [shipped] the fixed game and two reseeded, made/shot home – away: ${tally.games.join(' | ')}`);
  ok(`[shipped] both teams scored through the hoop over the fixed game and two reseeded (${tally.home} – ${tally.away})`, tally.home > 0 && tally.away > 0);

  console.log('\nT. the owner\'s switch flips (2026-12-01), at their shipped defaults');
  await ownerSwitches(B);

  console.log('\nU. physics arms (arena.physicsArms, OFF: measured)');
  await arms(B);

  console.log('\nV. a loose ball on the floor can be gathered (arena.floorGather, a bug fix)');
  await floorGather(B);

  console.log('\nS. soccer on the same core');
  await soccerPhysics();
  await soccerLive(B);
  await soccer3v3(B);

  console.log(`\nphysics-arena: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}

/** The soccer ball, the frames and the sensor in a bare soccer world. */
async function soccerPhysics() {
  const { world, dispose } = await makeSoccerWorld();
  const h = 1 / 120, r = SOCCER_BALL.r;
  const fly = (from: P3, vel: P3, spin: P3, sec: number, each?: (a: P3, b: P3) => void): P3 => {
    world.ball.teleport(from);
    world.step(h);
    world.ball.launch(vel, spin);
    let prev = { ...from };
    for (let i = 0; i < sec / h; i++) {
      world.step(h);
      const p = world.ball.pos, now = { x: p.x, y: p.y, z: p.z };
      each?.(prev, now);
      prev = now;
    }
    return prev;
  };
  // curl: 25 m/s at 8 degrees, side spin +45 / 0 / -45 rad/s; where it crosses 13 m downfield
  const crossX = (spinY: number): number => {
    let x = NaN;
    const e = (8 * Math.PI) / 180;
    fly({ x: 0, y: r + 0.02, z: -8 }, { x: 0, y: 25 * Math.sin(e), z: 25 * Math.cos(e) }, { x: 0, y: spinY, z: 0 }, 1.2, (_a, b) => { if (Number.isNaN(x) && b.z >= 5) x = b.x; });
    return x;
  };
  const right = crossX(45), straight = crossX(0), left = crossX(-45);
  ok(`side spin bends it: +45 rad/s ends ${right.toFixed(2)} m right, -45 ${left.toFixed(2)} m, none ${straight.toFixed(3)} m (bend ≥ 0.4 m each way, straight ≤ 0.05)`, right > 0.4 && left < -0.4 && Math.abs(straight) < 0.05);
  // drag: a 30 m/s drive along the ground's height, its speed after ~20 m
  let at20 = NaN;
  fly({ x: 0, y: 1.0, z: -12 }, { x: 0, y: 2.5, z: 30 }, { x: 0, y: 0, z: 0 }, 1.0, (_a, b) => { if (Number.isNaN(at20) && b.z >= 8) { const v = world.ball.vel(); at20 = v.length(); } });
  ok(`air drag slows a 30 m/s strike: ${at20.toFixed(1)} m/s after 20 m (< 27)`, at20 < 27 && at20 > 15);
  // rolling: a ball rolled at 6 m/s stops
  const rest = fly({ x: -3, y: r, z: -6 }, { x: 0, y: 0, z: 6 }, { x: 0, y: 0, z: 0 }, 5);
  const still = world.ball.vel().length();
  ok(`a ball rolled at 6 m/s stops (${(rest.z + 6).toFixed(1)} m later, speed ${still.toFixed(2)} m/s)`, still < 0.15 && rest.z + 6 > 3 && rest.z + 6 < 14);
  // no tunnelling: 40 shots at 30 m/s straight at the posts and the bar
  const segs = goalFrame('north');
  const segDist = (p: P3, a: P3, b: P3) => {
    const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z, L = abx * abx + aby * aby + abz * abz;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / L));
    return Math.hypot(p.x - a.x - abx * t, p.y - a.y - aby * t, p.z - a.z - abz * t);
  };
  let worst = 0, through = 0;
  for (let k = 0; k < 40; k++) {
    const sg = segs[k % 3], t = ((k * 7) % 10) / 10 + 0.05;
    const tgt = { x: sg.a.x + (sg.b.x - sg.a.x) * t, y: sg.a.y + (sg.b.y - sg.a.y) * t, z: sg.a.z };
    const from = { x: tgt.x * 0.6 + ((k % 5) - 2) * 0.3, y: Math.max(r + 0.05, tgt.y - 0.3), z: tgt.z - 9 };
    const d = Math.hypot(tgt.x - from.x, tgt.y - from.y, tgt.z - from.z);
    const vel = { x: ((tgt.x - from.x) / d) * 30, y: ((tgt.y - from.y) / d) * 30 + 0.8, z: ((tgt.z - from.z) / d) * 30 };
    let hitPost = false;
    const end = fly(from, vel, { x: 0, y: 0, z: 0 }, 0.8, (a, b) => {
      for (let q = 0; q <= 8; q++) {
        const p = { x: a.x + (b.x - a.x) * (q / 8), y: a.y + (b.y - a.y) * (q / 8), z: a.z + (b.z - a.z) * (q / 8) };
        for (const s2 of segs) { const pen = r + GOAL.postR - segDist(p, s2.a, s2.b); worst = Math.max(worst, pen); if (pen > -0.01) hitPost = true; }
      }
    });
    if (hitPost && end.z > goalLineZ('north') + GOAL.depth + 0.5) through++;
  }
  ok(`40 shots at 30 m/s at the posts and the bar: deepest overlap ${(worst * 100).toFixed(1)} cm (≤ 3 cm), none through the frame (${through})`, worst <= 0.03 && through === 0);
  // the sensor against the label: 80 shots at the mouth from round the box
  let agree = 0, goals = 0, n = 0;
  for (let k = 0; k < 80; k++) {
    const from = { x: ((k * 37) % 11) - 5, y: r, z: 13 - 6 - ((k * 13) % 7) };
    const aimX = (((k * 29) % 21) - 10) / 10 * (GOAL.halfW + 1.2), aimY = ((k * 17) % 9) / 9 * (GOAL.h + 0.8);
    const tz = goalLineZ('north'), d = Math.hypot(aimX - from.x, tz - from.z), sp = 14 + (k % 6) * 2.5;
    const tFly = d / sp, vy = (aimY - from.y) / tFly + 0.5 * 9.81 * tFly;
    let sensed = false;
    const end = fly(from, { x: ((aimX - from.x) / d) * sp, y: vy, z: ((tz - from.z) / d) * sp }, { x: 0, y: 0, z: 0 }, 3, (a, b) => { if (goalCrossing(a, b) === 'north') sensed = true; });
    const label = inGoalNet(end, 'north') || (end.z > tz + r && Math.abs(end.x) < GOAL.halfW && end.y < GOAL.h + 0.3);
    n++; goals += +label; agree += +(sensed === label);
  }
  ok(`the goal sensor agrees with the resting-place label on ${agree}/${n} shots (${goals} goals; ≥ 98 %)`, agree / n >= 0.98 && goals > 10 && goals < n - 10);
  void PITCH;
  dispose();
}

/** The live soccer mode: clean against mistimed strikes, then three minutes of play. */
async function soccerLive(B: typeof import('@babylonjs/core')) {
  const { PhysicsArenaSoccerMode, arenaSoccerSeam, arenaSoccerStats } = await import('../lib/babylon/modes/PhysicsArenaSoccerMode');
  const mk = async () => {
    const engine = new B.NullEngine(); engine.getDeltaTime = () => 1000 / 60;
    const scene = new B.Scene(engine);
    const camera = new B.UniversalCamera('cams', new B.Vector3(0, 6, -14), scene);
    const hud: Record<string, unknown> = {};
    const cards: Card[] = [];
    const dir = { mode: 'follow', suspended: false, stickWorldLatched: (x: number, y: number) => new B.Vector3(x, 0, -y), look: () => {}, update: () => {}, snapTo: () => {} };
    const ctx = { scene, camera, camDirector: dir, heroRef: { current: null }, objectiveRef: { current: null }, setHud: (u: Record<string, unknown>) => Object.assign(hud, u),
      card: (outcome: string, score: number, stats: Record<string, number>, detail: Card['detail']) => { cards.push({ outcome, score, stats, detail }); } } as never;
    await PhysicsArenaSoccerMode.load(ctx);
    return { engine, scene, ctx, hud, cards };
  };
  // strikes from 12 m at the corners: at the foot vs 0.55 m off it (the same power and aim)
  {
    const { engine, scene, ctx, cards } = await mk();
    const seam = arenaSoccerSeam(scene) as unknown as { place: (x: number, z: number, off?: number) => void; kick: (k: string, p: number, yaw: number, c: number) => void; quiet: (on: boolean) => void };
    seam.quiet(true);
    const tz = goalLineZ('north');
    const shoot = (deg: number, off: number, corner: number): boolean => {
      const a = (deg * Math.PI) / 180, d = 12;
      const x = Math.sin(a) * d, z = tz - Math.cos(a) * d;
      seam.place(x, z, off);
      for (let f = 0; f < 3; f++) PhysicsArenaSoccerMode.update(ctx, 1 / 60);
      const before = arenaSoccerStats(scene)!.goals.me;
      seam.kick('shot', 0.75, Math.atan2(corner * 0.95 - x, tz - z), 0);
      for (let f = 0; f < 150; f++) PhysicsArenaSoccerMode.update(ctx, 1 / 60);
      return arenaSoccerStats(scene)!.goals.me > before;
    };
    let clean = 0, off = 0, n = 0;
    for (const deg of [-35, -20, -8, 0, 8, 20, 35]) for (const corner of [-1, 1]) { clean += +shoot(deg, 0, corner); off += +shoot(deg, 0.55, corner); n++; }
    console.log(`     12 m strikes at the corners: clean ${clean}/${n}, 0.55 m off the sweet spot ${off}/${n}`);
    // (the bar is the gap, as the jump shot's: a scuffed strike from 12 m at a keeper-less 3 m goal still goes in some of the time)
    ok(`a clean strike scores clearly more than one off the foot (${clean}/${n} ≥ 70 %, a gap of ${Math.round((100 * (clean - off)) / n)} points ≥ 40)`, clean / n >= 0.7 && (clean - off) / n >= 0.4);
    // the first game to 3 (SOCCER_GAME_TO, owner 2026-12-01) among those strikes went to the page with its goal log: the server
    // rebuilds the same 3 from it (the strikes keep scoring past 3 through the seam's own resets, so only the first card is a real game)
    cardsRebuild('', 'arenaSoccer', cards.slice(0, 1), 600);
    scene.dispose(); engine.dispose();
  }
  // three minutes: a bot that chases the ball, dribbles north and shoots from range
  {
    const { engine, scene, ctx, hud } = await mk();
    const phases = new Set<string>();
    let threw: unknown = null, nan = false, xDown = -1;
    try {
      const ball = scene.getMeshByName('ball')!, me = scene.getTransformNodeByName('arena_soccer_me')!;
      for (let f = 0; f < 60 * 180; f++) {
        const t = f / 60, b = ball.position, p = me.position;
        const tz = goalLineZ('north');
        const atFeet = Math.hypot(b.x - p.x, b.z - p.z) < 0.9;
        if (f % 4 === 0 && xDown < 0) {
          // to the ball (behind it, toward the goal) — with it, at the goal
          const gx = atFeet ? 0 : b.x, gz = atFeet ? tz : b.z - 0.5;
          const dx = gx - p.x, dz = gz - p.z, d = Math.hypot(dx, dz) || 1;
          PhysicsArenaSoccerMode.onInput(ctx, { t: 'stick', side: 'L', x: d < 0.2 ? 0 : dx / d, y: d < 0.2 ? 0 : -dz / d });
          PhysicsArenaSoccerMode.onInput(ctx, { t: 'button', btn: 'R1', pressed: !atFeet });
        }
        if (atFeet && tz - p.z < 11 && xDown < 0 && f % 30 === 0) { PhysicsArenaSoccerMode.onInput(ctx, { t: 'button', btn: 'X', pressed: true }); xDown = t; }
        if (xDown >= 0 && t - xDown > 0.5) { PhysicsArenaSoccerMode.onInput(ctx, { t: 'button', btn: 'X', pressed: false }); xDown = -1; }
        PhysicsArenaSoccerMode.update(ctx, 1 / 60);
        if (hud.arenaPhase) phases.add(String(hud.arenaPhase));
        if (!Number.isFinite(b.x + b.y + b.z)) nan = true;
      }
    } catch (e) { threw = e; console.error(e); }
    const st = arenaSoccerStats(scene);
    console.log(`     three minutes: ${st?.score.me}–${st?.score.foe} (goals ${st?.goals.me}/${st?.goals.foe}); shots ${st?.shots.me}/${st?.shots.foe}; touches ${st?.touches.me}/${st?.touches.foe}; tackles ${st?.tackles.me}/${st?.tackles.foe}; posts ${st?.posts}; air kicks ${st?.whiffs}; drops ${st?.drops}; phases ${[...phases].join('/')}`);
    ok('three minutes of soccer ran without a throw, the ball a number', threw === null && !nan);
    ok('the game went kick-off → live → scored', phases.has('kickoff') && phases.has('live') && phases.has('scored'));
    ok('both sides scored (the ball through the goal, read by the sensor)', !!st && st.goals.me > 0 && st.goals.foe > 0);
    scene.dispose(); engine.dispose();
  }
}

/** Slice 2: the keepers against the keeper-less control, then three minutes of 3v3 played by the AI on both sides. */
async function soccer3v3(B: typeof import('@babylonjs/core')) {
  const { PhysicsArenaSoccer3v3Mode: M, arenaSoccer3v3Seam, arenaSoccer3v3Stats } = await import('../lib/babylon/modes/PhysicsArenaSoccer3v3Mode');
  const mk = async () => {
    const engine = new B.NullEngine(); engine.getDeltaTime = () => 1000 / 60;
    const scene = new B.Scene(engine);
    const camera = new B.UniversalCamera('cams', new B.Vector3(0, 6, -14), scene);
    const dir = { mode: 'follow', suspended: false, stickWorldLatched: (x: number, y: number) => new B.Vector3(x, 0, -y), look: () => {}, update: () => {}, snapTo: () => {} };
    const ctx = { scene, camera, camDirector: dir, heroRef: { current: null }, objectiveRef: { current: null }, setHud: () => {}, card: () => {} } as never;
    await M.load(ctx);
    type Seam = { place: (x: number, z: number) => void; kick: (p: number, yaw: number, c: number) => void; quiet: (on: boolean) => void; keepersOff: (on: boolean) => void; auto: (on: boolean) => void };
    return { engine, scene, ctx, seam: arenaSoccer3v3Seam(scene) as unknown as Seam };
  };
  const tz = goalLineZ('north');
  // the same 12 m strikes (inside the posts, the power of a firm shot) with the keeper in goal and with him stood aside
  const strikes = async (keeper: boolean): Promise<{ goals: number; corners: number; saves: number; n: number }> => {
    const { engine, scene, ctx, seam } = await mk();
    seam.quiet(true); seam.keepersOff(!keeper);
    let goals = 0, corners = 0, n = 0;
    // aims a ball's width inside a post (a corner) and half a metre off the centre
    for (const deg of [-30, -15, 0, 15, 30]) for (const aim of [-1.3, -0.5, 0.5, 1.3]) {
      const a = (deg * Math.PI) / 180, x = Math.sin(a) * 12, z = tz - Math.cos(a) * 12;
      seam.place(x, z);
      for (let f = 0; f < 45; f++) M.update(ctx, 1 / 60);
      const before = arenaSoccer3v3Stats(scene)!.goals.home;
      seam.kick(0.7, Math.atan2(aim - x, tz - z), 0);
      for (let f = 0; f < 120; f++) M.update(ctx, 1 / 60);
      const g = +(arenaSoccer3v3Stats(scene)!.goals.home > before);
      goals += g; if (Math.abs(aim) > 1) corners += g; n++;
    }
    const saves = arenaSoccer3v3Stats(scene)!.saves.away;
    scene.dispose(); engine.dispose();
    return { goals, corners, saves, n };
  };
  const withK = await strikes(true), without = await strikes(false);
  console.log(`     12 m strikes inside the posts: with the keeper ${withK.goals}/${withK.n} in (the corners ${withK.corners}/${withK.n / 2}; ${withK.saves} saved), keeper stood aside ${without.goals}/${without.n}`);
  ok(`a keeper in goal saves by contact: the same strikes score clearly less (${withK.goals} vs ${without.goals} of ${withK.n}, a gap ≥ 25 %) and he is credited saves`, (without.goals - withK.goals) / withK.n >= 0.25 && withK.saves > 0);
  ok(`…and he can be beaten: the corners go in clearly more than the middle (${withK.corners} vs ${withK.goals - withK.corners} of ${withK.n / 2}, corners ≥ 30 %)`, withK.corners / (withK.n / 2) >= 0.3 && withK.corners > withK.goals - withK.corners);
  // three minutes, the AI on both sides
  {
    const { engine, scene, ctx, seam } = await mk();
    seam.auto(true);
    let threw: unknown = null, nan = false;
    try {
      const ball = scene.getMeshByName('ball')!;
      for (let f = 0; f < 60 * 180; f++) { M.update(ctx, 1 / 60); const b = ball.position; if (!Number.isFinite(b.x + b.y + b.z)) nan = true; }
    } catch (e) { threw = e; console.error(e); }
    const st = arenaSoccer3v3Stats(scene);
    console.log(`     three minutes of 3v3: goals ${st?.goals.home}/${st?.goals.away}; shots ${st?.shots.home}/${st?.shots.away} (on target ${st?.onTarget.home}/${st?.onTarget.away}); passes ${st?.completed}/${st?.passes} reached a team-mate; saves ${st?.saves.home}/${st?.saves.away} (catches ${st?.catches}); tackles ${st?.tackles}; posts ${st?.posts}; air kicks ${st?.whiffs}; drops ${st?.drops}; the ball in each attacking half ${Math.round(st?.half.home ?? 0)}/${Math.round(st?.half.away ?? 0)} s`);
    ok('three minutes of 3v3 soccer ran without a throw, the ball a number', threw === null && !nan);
    // (not "both sides scored", the 1v1's bar: with keepers in goal the AI's match scores about one goal in two minutes, so three
    // minutes of it are often goalless; what the AI can be held to is attacking from both ends)
    ok('both sides attacked: shots on target from each (at least 2), the ball in each attacking half for at least a fifth of the play', !!st && st.onTarget.home >= 2 && st.onTarget.away >= 2 && Math.min(st.half.home, st.half.away) >= 0.2 * (st.half.home + st.half.away));
    ok('passes reached team-mates (at least a third of them, and at least 10)', !!st && st.completed >= 10 && st.completed / Math.max(1, st.passes) >= 1 / 3);
    ok('the keepers saved shots', !!st && st.saves.home + st.saves.away > 0);
    ok(`the ball was dropped back into play (a dead ball for 4 s) at most 4 times (${st?.drops})`, !!st && st.drops <= 4);
    scene.dispose(); engine.dispose();
  }
}

/** What the live modes need in node: the character and ball-skin loads fail (no fetch) and the mode plays without them; the court's
 *  painted floor is a DynamicTexture, so a 2-D context that accepts every call and draws nothing. */
function nodeShims(): void {
  process.on('unhandledRejection', () => {});
  const g = globalThis as unknown as { OffscreenCanvas?: unknown };
  if (!g.OffscreenCanvas) {
    const ctx2d = () => new Proxy({} as Record<string | symbol, unknown>, { get: (t, k) => (k in t ? t[k] : () => ({})), set: (t, k, v) => { t[k] = v; return true; } });
    g.OffscreenCanvas = class { width: number; height: number; constructor(w: number, h: number) { this.width = w; this.height = h; } getContext() { return ctx2d(); } };
  }
}

/** The mode's own load / onInput / update on a NullEngine scene, with a camera director stub (the follow camera is not under test). */
async function liveLoop(B: typeof import('@babylonjs/core'), contact = false, hands: boolean | null = false) {
  const { setFeelUser, setFeelSession, setFeelOverride, resetFeelOverride } = await import('../lib/feel-panel/feel');
  setFeelUser(true); setFeelSession(null); setFeelOverride('arena.knockdowns', contact ? 1 : 0); setFeelOverride('arena.fouls', contact ? 1 : 0);
  // hands: false = the capsules (the condition run F was written for, before 2026-12-01); null = the shipped default (ON since the
  // owner's 2026-12-01 pick). With them on, this scripted shooter (it shoots on a timer, open or not) is blocked often by the rival's
  // hands: the shipped configuration is K's [shipped] run, whose bot shares the floor with the whistle.
  if (hands === null) resetFeelOverride('arena.physicsHands'); else setFeelOverride('arena.physicsHands', hands ? 1 : 0);
  if (process.env.PA_GATHER) setFeelOverride('arena.floorGather', Number(process.env.PA_GATHER)); if (process.env.PA_LOOSE) setFeelOverride('arena.looseBallFair', Number(process.env.PA_LOOSE));   // a probe's A/B
  const tag = contact && hands === null ? '[shipped] ' : contact ? '[contact] ' : hands ? '[hands] ' : '';
  nodeShims();
  const { PhysicsArenaMode, arenaStats } = await import('../lib/babylon/modes/PhysicsArenaMode');
  const engine = new B.NullEngine();
  engine.getDeltaTime = () => 1000 / 60;
  const scene = new B.Scene(engine);
  const camera = new B.UniversalCamera('cam', new B.Vector3(0, 3, 12), scene);
  const hud: Record<string, unknown> = {};
  const phases = new Set<string>(); const scores = new Set<string>(); const banners = new Set<string>();
  const dir = {
    mode: 'follow', suspended: false,
    stickWorldLatched: (x: number, y: number) => new B.Vector3(x, 0, -y),
    look: () => {}, update: () => {}, snapTo: () => {}, forwardFlatToRef: (o: InstanceType<typeof B.Vector3>) => o.set(0, 0, -1),
  };
  const ctx = {
    scene, camera, camDirector: dir, heroRef: { current: null }, objectiveRef: { current: null },
    setHud: (u: Record<string, unknown>) => { Object.assign(hud, u); if (u.arenaPhase) phases.add(String(u.arenaPhase)); if (u.arenaScore) scores.add(String(u.arenaScore)); if (u.arenaBanner) banners.add(String(u.arenaBanner)); },
    card: (outcome: string, score: number, stats: Record<string, number>, detail: Card['detail']) => { cards.push({ outcome, score, stats, detail }); },
  } as never;
  const cards: Card[] = [];
  let threw: unknown = null;
  let worstY = Infinity, nan = false;
  try {
    await PhysicsArenaMode.load(ctx);
    PhysicsArenaMode.onPlay?.(ctx);
    const ball = scene.getMeshByName('ball')!;
    let xDownAt = -1, mineSince = 0;
    for (let f = 0; f < 60 * 180; f++) {
      const t = f / 60;
      // me: with the ball and live, shoot about 1 s after the catch, letting go about at the top of the jump (0.47 s after the press)
      const meAt = scene.getTransformNodeByName('arena_me_body')!.position;
      const fromRim = Math.hypot(meAt.x, meAt.z + 0.6);
      // [shipped] (hands on): he shoots only when open (the rival 1.4 m off or more), as a player does: on a timer into the rival's
      // physics hands he is blocked so often that one basket in three minutes is a coin flip (1 of 5 then 0 of 9 across two rule tweaks);
      // after 3 s on the ball he goes up anyway (there is no shot clock: a bot that only shoots open would hold it all game)
      const foeNow = scene.getTransformNodeByName('arena_foe_body')!.position;
      if (hud.arenaPoss !== 'me' || hud.arenaPhase !== 'live') mineSince = t;
      const open = hands !== null || Math.hypot(foeNow.x - meAt.x, foeNow.z - meAt.z) >= 1.4 || t - mineSince > 3;   // …or 3 s on the ball anyway
      if (hud.arenaPoss === 'me' && hud.arenaPhase === 'live' && xDownAt < 0 && f % 90 === 0 && fromRim > 2.5 && fromRim < 5.5 && open) { PhysicsArenaMode.onInput(ctx, { t: 'button', btn: 'X', pressed: true }); xDownAt = t; }
      if (xDownAt >= 0 && t - xDownAt > 0.46) { PhysicsArenaMode.onInput(ctx, { t: 'button', btn: 'X', pressed: false }); xDownAt = -1; }
      // off the ball: go to it (a loose ball, his dribble), reach for it now and then
      const meNode = scene.getTransformNodeByName('arena_me_body')!;
      if (hud.arenaPhase === 'live' && xDownAt < 0 && f % 6 === 0) {
        // on his ball: sag 1.5 m off him toward the ring (a fair defender, no reaching); otherwise go to the ball
        const foeAt = scene.getTransformNodeByName('arena_foe_body')!.position;
        const fr = Math.hypot(foeAt.x, foeAt.z + 0.6) || 1;
        const goal = hud.arenaPoss === 'foe' ? { x: foeAt.x - (foeAt.x / fr) * 1.5, z: foeAt.z - ((foeAt.z + 0.6) / fr) * 1.5 } : { x: ball.position.x, z: ball.position.z };
        const dx = goal.x - meNode.position.x, dz = goal.z - meNode.position.z, d = Math.hypot(dx, dz);
        const mine = hud.arenaPoss === 'me' && d < 0.9;
        // with it under the ring: dribble out to the elbow first (nobody shoots from under the iron)
        // …and from past the arc, in to a jump shot's range (5.5 m)
        const out = mine && fromRim < 3.2 ? { x: meAt.x / (fromRim || 1), z: (meAt.z + 0.6) / (fromRim || 1) }
          : mine && fromRim > 5.0 ? { x: -meAt.x / fromRim, z: -(meAt.z + 0.6) / fromRim } : null;
        const sx = out ? out.x : mine || d < 0.3 ? 0 : dx / d, sz = out ? out.z : mine || d < 0.3 ? 0 : dz / d;
        PhysicsArenaMode.onInput(ctx, { t: 'stick', side: 'L', x: sx, y: -sz });

      }
      // on his ball: B passes the check
      if (hud.arenaPoss === 'foe' && hud.arenaPhase === 'check' && f % 60 === 0) PhysicsArenaMode.onInput(ctx, { t: 'button', btn: 'B', pressed: true });
      PhysicsArenaMode.update(ctx, 1 / 60);
      const p = ball.position;
      if (!Number.isFinite(p.x + p.y + p.z)) nan = true;
      worstY = Math.min(worstY, p.y);
    }
  } catch (e) { threw = e; console.error(e); }
  ok(`${tag}three minutes ran without a throw`, threw === null);
  ok(`${tag}the ball stayed a number and above the floor (lowest centre ${worstY.toFixed(3)} m)`, !nan && worstY >= BALL_R - 0.03);
  ok(`${tag}the game went check → live → scored (${[...phases].join(', ')})`, phases.has('check') && phases.has('live') && phases.has('scored'));
  const finals = [...scores];
  console.log(`     scores seen: ${finals.join(' ')}`);
  const both = finals.some((x) => /^[1-9]/.test(x)) && finals.some((x) => /–[1-9]/.test(x));
  ok(`${tag}both sides scored through the hoop`, both);
  console.log(`     calls: ${[...banners].slice(0, 14).join(' | ')}`);
  const st = arenaStats(scene);
  if (st) console.log(`     shots me ${st.makes.me}/${st.shots.me}, rival ${st.makes.foe}/${st.shots.foe}; lost handles ${st.lostHandles}; steals ${st.steals}; physics ${(st.physMsSum / Math.max(1, st.frames)).toFixed(2)} ms a frame (node, max ${st.physMsMax.toFixed(1)})`);
  if (st) console.log(`     ${tag}body contacts ${st.bodyHits} (hardest ${st.hardestHitMps.toFixed(1)} m/s); knockdowns ${st.knockdowns}; fouls ${JSON.stringify(st.fouls)}; and-ones ${st.andOnes}; hand blocks ${st.blocksByHand}`);
  if (!contact) ok('knobs off: no knockdown and no foul is ever called', !!st && st.knockdowns === 0 && Object.keys(st.fouls).length === 0);
  cardsRebuild(tag, 'arenaHoops', cards, 180);
  if (!contact) ok('the three minutes finished at least one game (a card to post)', cards.length >= 1);
  setFeelOverride('arena.knockdowns', 0); setFeelOverride('arena.fouls', 0); setFeelOverride('arena.physicsHands', 0);
  ok(`${tag}the rival shoots and makes some, and misses some (the physics decides, not a script)`, !!st && st.shots.foe > 4 && st.makes.foe > 0 && st.makes.foe < st.shots.foe);
  scene.dispose(); engine.dispose();
}

async function dunks(B: typeof import('@babylonjs/core')) {
  const { PhysicsArenaMode, arenaSeam, arenaStats } = await import('../lib/babylon/modes/PhysicsArenaMode');
  const engine = new B.NullEngine();
  engine.getDeltaTime = () => 1000 / 60;
  const scene = new B.Scene(engine);
  const camera = new B.UniversalCamera('camd', new B.Vector3(0, 3, 12), scene);
  const dir = { mode: 'follow', suspended: false, stickWorldLatched: (x: number, y: number) => new B.Vector3(x, 0, -y), look: () => {}, update: () => {}, snapTo: () => {} };
  const ctx = { scene, camera, camDirector: dir, heroRef: { current: null }, objectiveRef: { current: null }, setHud: () => {} } as never;
  await PhysicsArenaMode.load(ctx);
  const seam = arenaSeam(scene) as unknown as { place: (x: number, z: number) => void; quiet: (on: boolean) => void };
  seam.quiet(true);
  const me = scene.getTransformNodeByName('arena_me_body')!;
  const run = (deg: number, leaveAt: number, letGoAfter = -1): boolean => {
    const a = (deg * Math.PI) / 180, start = 5.5;
    seam.place(Math.sin(a) * start, -0.6 + Math.cos(a) * start);
    const before = arenaStats(scene)!.makes.me;
    for (let f = 0; f < 30; f++) PhysicsArenaMode.update(ctx, 1 / 60);   // the catch and the first push
    PhysicsArenaMode.onInput(ctx, { t: 'button', btn: 'R1', pressed: true });
    let pressed = false, pressedAt = 0;
    for (let f = 0; f < 60 * 4; f++) {
      const dx = -me.position.x, dz = -0.6 - me.position.z, d = Math.hypot(dx, dz);
      if (d > 0.25) PhysicsArenaMode.onInput(ctx, { t: 'stick', side: 'L', x: dx / d, y: -dz / d });   // the stick stays on the ring (a player runs through the dunk)
      else PhysicsArenaMode.onInput(ctx, { t: 'stick', side: 'L', x: 0, y: 0 });
      if (!pressed && d < leaveAt) { PhysicsArenaMode.onInput(ctx, { t: 'button', btn: 'X', pressed: true }); pressed = true; }
      if (pressed && letGoAfter >= 0 && (pressedAt += 1 / 60) > letGoAfter) { PhysicsArenaMode.onInput(ctx, { t: 'button', btn: 'X', pressed: false }); letGoAfter = -1; }
      PhysicsArenaMode.update(ctx, 1 / 60);
    }
    PhysicsArenaMode.onInput(ctx, { t: 'button', btn: 'X', pressed: false });
    PhysicsArenaMode.onInput(ctx, { t: 'button', btn: 'R1', pressed: false });
    for (let f = 0; f < 60; f++) PhysicsArenaMode.update(ctx, 1 / 60);
    return arenaStats(scene)!.makes.me > before;
  };
  let good = 0, bad = 0, n = 0; const row: string[] = [];
  for (const deg of [-50, -25, -10, 0, 10, 25, 50]) {
    const gd = run(deg, 1.75), bd = run(deg, 1.75, 0.2);
    good += +gd; bad += +bd; n++; row.push(`${deg}°:${gd ? 'Y' : 'n'}${bd ? 'Y' : 'n'}`);
  }
  console.log(`     jammed at the top: ${good}/${n}; let go 0.2 s after the press (ball still under the ring): ${bad}/${n}  [${row.join(' ')}]`);
  ok(`a dunk jammed over the ring goes through (${good}/${n} ≥ 5) and one let go under it mostly does not (${bad}/${n} ≤ 2)`, good >= 5 && bad <= 2);
  scene.dispose(); engine.dispose();
}

/** Three minutes of the arena's 3v3 headless; returns the physics steps' mean cost a frame (node). */
/** owner-calls-2 (owner 2026-12-01, round 2, arms 0 -> 2): `o.arms` pins arena.physicsArms for this game (else the shipped value);
 *  `o.seed` reseeds the game's dice (arena3v3Autoplay, the human's body still scripted); `o.tally` adds the makes to it instead of
 *  asserting "both teams scored" on this one game (the caller asserts it over the games it tallied); `o.light`: a tally-only game,
 *  asserting only that it ran (no throw, the ball a number) and never stood in the check. Every game asserts that last one. */
type ThreesOpts = { arms?: number; seed?: number; tally?: { home: number; away: number; games: string[] }; light?: boolean };
async function threes(B: typeof import('@babylonjs/core'), hands: boolean, contact = false, o: ThreesOpts = {}): Promise<number> {
  const { setFeelUser, setFeelSession, setFeelOverride, resetFeelOverride } = await import('../lib/feel-panel/feel');
  setFeelUser(true); setFeelSession(null); setFeelOverride('arena.physicsHands', hands ? 1 : 0);
  if (o.arms !== undefined) setFeelOverride('arena.physicsArms', o.arms);
  setFeelOverride('arena.knockdowns', contact ? 1 : 0); setFeelOverride('arena.fouls', contact ? 1 : 0);
  if (process.env.PA_GATHER) setFeelOverride('arena.floorGather', Number(process.env.PA_GATHER)); if (process.env.PA_LOOSE) setFeelOverride('arena.looseBallFair', Number(process.env.PA_LOOSE));
  const { PhysicsArena3v3Mode, arena3v3Stats, arena3v3Autoplay } = await import('../lib/babylon/modes/PhysicsArena3v3Mode');
  const engine = new B.NullEngine(); engine.getDeltaTime = () => 1000 / 60;
  const scene = new B.Scene(engine);
  const camera = new B.UniversalCamera('cam33', new B.Vector3(0, 3, 12), scene);
  const hud: Record<string, unknown> = {};
  const dir = { mode: 'follow', suspended: false, stickWorldLatched: (x: number, y: number) => new B.Vector3(x, 0, -y), look: () => {}, update: () => {}, snapTo: () => {} };
  const cards: Card[] = [];
  const ctx = { scene, camera, camDirector: dir, heroRef: { current: null }, objectiveRef: { current: null }, setHud: (u: Record<string, unknown>) => Object.assign(hud, u),
    card: (outcome: string, score: number, stats: Record<string, number>, detail: Card['detail']) => { cards.push({ outcome, score, stats, detail }); } } as never;
  let threw: unknown = null, worstY = Infinity, nan = false, physMs = 0, frames = 0, checkRun = 0, checkLongest = 0;
  try {
    await PhysicsArena3v3Mode.load(ctx);
    if (o.seed !== undefined) arena3v3Autoplay(scene, o.seed, false);
    const ball = scene.getMeshByName('ball')!, me = scene.getTransformNodeByName('arena3v3_body_0')!;
    let xDownAt = -1;
    for (let f = 0; f < 60 * 180; f++) {
      const t = f / 60;
      const d = Math.hypot(me.position.x, me.position.z + 0.6);
      const mine = Math.hypot(ball.position.x - me.position.x, ball.position.z - me.position.z) < 0.9 && hud.arenaPoss === 'home';
      if (f % 6 === 0 && xDownAt < 0) {
        // me: with the ball, into range then shoot; without, toward the ball, and call for it now and then
        // on their ball, a fair defender: 1.5 m off my man (away player 1) toward the ring, no ball-hawking
        const man = scene.getTransformNodeByName('arena3v3_body_3')!.position, mr = Math.hypot(man.x, man.z + 0.6) || 1;
        const theirs = hud.arenaPoss === 'away';
        const gx = mine ? (d > 5.0 ? 0 : me.position.x * 2) : theirs ? man.x - (man.x / mr) * 1.5 : ball.position.x;
        const gz = mine ? (d > 5.0 ? -0.6 : me.position.z * 2) : theirs ? man.z - ((man.z + 0.6) / mr) * 1.5 : ball.position.z;
        const dx = gx - me.position.x, dz = gz - me.position.z, n = Math.hypot(dx, dz) || 1;
        PhysicsArena3v3Mode.onInput(ctx, { t: 'stick', side: 'L', x: n < 0.3 ? 0 : dx / n, y: n < 0.3 ? 0 : -dz / n });
        if (!mine && !theirs && f % 240 === 0) PhysicsArena3v3Mode.onInput(ctx, { t: 'button', btn: 'Y', pressed: true });   // call for it
      }
      if (mine && hud.arenaPhase === 'live' && d > 2.5 && d < 5.5 && xDownAt < 0 && f % 60 === 0) {
        if (f % 120 === 0) PhysicsArena3v3Mode.onInput(ctx, { t: 'button', btn: 'B', pressed: true });   // half the time a pass
        else { PhysicsArena3v3Mode.onInput(ctx, { t: 'button', btn: 'X', pressed: true }); xDownAt = t; }
      }
      if (xDownAt >= 0 && t - xDownAt > 0.46) { PhysicsArena3v3Mode.onInput(ctx, { t: 'button', btn: 'X', pressed: false }); xDownAt = -1; }
      if (hud.arenaPhase === 'check' && f % 60 === 0) PhysicsArena3v3Mode.onInput(ctx, { t: 'button', btn: 'B', pressed: true });
      const t0 = performance.now();
      PhysicsArena3v3Mode.update(ctx, 1 / 60);
      physMs += performance.now() - t0; frames++;
      const p = ball.position;
      if (!Number.isFinite(p.x + p.y + p.z)) nan = true;
      worstY = Math.min(worstY, p.y);
      checkRun = hud.arenaPhase === 'check' ? checkRun + 1 / 60 : 0; checkLongest = Math.max(checkLongest, checkRun);
    }
  } catch (e) { threw = e; console.error(e); }
  const st = arena3v3Stats(scene);
  console.log(`     ${hands ? 'hands ON ' : 'hands OFF'}: score ${st?.score.home}–${st?.score.away}; shots home ${st?.makes.home}/${st?.shots.home}, away ${st?.makes.away}/${st?.shots.away}; passes ${st?.passes} (caught ${st?.completed}, picked off ${st?.intercepted}); steals ${st?.steals}; lost handles ${st?.lostHandles}; hand blocks ${st?.blocksByHand}`);
  const tag = (hands && contact ? '[shipped] ' : `${hands ? '[hands] ' : ''}${contact ? '[contact] ' : ''}`) + (o.arms !== undefined ? `[arms ${o.arms}] ` : '') + (o.seed !== undefined ? `[seed ${o.seed}] ` : '');
  if (st?.callLog.length) console.log(`     first calls: ${st.callLog.join(' | ')}`);
  console.log(`     ${tag || '[knobs off] '}body contacts ${st?.bodyHits} (hardest ${st?.hardestHitMps.toFixed(1)} m/s); knockdowns ${st?.knockdowns}; fouls ${JSON.stringify(st?.fouls)}; and-ones ${st?.andOnes}`);
  // owner-calls-2: a check pass knocked loose stood the game still for good (arena.checkResetSec): no check lasts 15 s
  ok(`${tag}the game never stood in the check (longest check ${checkLongest.toFixed(1)} s < 15)`, checkLongest < 15);
  if (o.light) ok(`${tag}three minutes of 3v3 ran without a throw, the ball a number (lowest centre ${worstY.toFixed(3)} m)`, threw === null && !nan && worstY > -1);
  else ok(`${tag}three minutes of 3v3 ran without a throw, the ball a number above the floor (lowest centre ${worstY.toFixed(3)} m)`, threw === null && !nan && worstY >= BALL_R - 0.03);
  if (!o.light) ok(`${tag}passes were thrown and caught through the physics (${st?.completed} of ${st?.passes})`, !!st && st.passes >= 5 && st.completed >= 3);
  if (o.tally) { o.tally.home += st?.makes.home ?? 0; o.tally.away += st?.makes.away ?? 0; o.tally.games.push(`${st?.makes.home}/${st?.shots.home} – ${st?.makes.away}/${st?.shots.away}`); }
  else ok(`${tag}both teams scored through the hoop`, !!st && st.makes.home > 0 && st.makes.away > 0);
  if (!contact) ok(`${tag}knobs off: no knockdown and no foul is ever called`, !!st && st.knockdowns === 0 && Object.keys(st.fouls).length === 0);
  if (cards.length) cardsRebuild(tag, 'arenaThrees', cards, 180);
  else console.log(`     ${tag}no game reached 21 in three minutes (no card to post)`);
  scene.dispose(); engine.dispose();
  setFeelOverride('arena.physicsHands', 0); setFeelOverride('arena.knockdowns', 0); setFeelOverride('arena.fouls', 0);
  if (o.arms !== undefined) resetFeelOverride('arena.physicsArms');
  return physMs / Math.max(1, frames);
}

/** A run with the ball into a set (quiet) rival: at a sprint and at a jog, with the contact knobs on and off. */
async function contactDirected(B: typeof import('@babylonjs/core'), shippedOnly = false): Promise<void> {
  const { setFeelUser, setFeelSession, setFeelOverride } = await import('../lib/feel-panel/feel');
  const { PhysicsArenaMode, arenaSeam, arenaStats } = await import('../lib/babylon/modes/PhysicsArenaMode');
  setFeelUser(true); setFeelSession(null);
  const { resetFeelOverride } = await import('../lib/feel-panel/feel');
  const run = async (sprint: boolean, on: boolean | null) => {
    if (on === null) { resetFeelOverride('arena.knockdowns'); resetFeelOverride('arena.fouls'); }   // the shipped defaults
    else { setFeelOverride('arena.knockdowns', on ? 1 : 0); setFeelOverride('arena.fouls', on ? 1 : 0); }
    const engine = new B.NullEngine(); engine.getDeltaTime = () => 1000 / 60;
    const scene = new B.Scene(engine);
    const camera = new B.UniversalCamera('camk', new B.Vector3(0, 3, 12), scene);
    const dir = { mode: 'follow', suspended: false, stickWorldLatched: (x: number, y: number) => new B.Vector3(x, 0, -y), look: () => {}, update: () => {}, snapTo: () => {} };
    const ctx = { scene, camera, camDirector: dir, heroRef: { current: null }, objectiveRef: { current: null }, setHud: () => {} } as never;
    await PhysicsArenaMode.load(ctx);
    const seam = arenaSeam(scene) as unknown as { place: (x: number, z: number) => void; quiet: (on: boolean) => void; state: () => { phase: string; possession: string } };
    seam.quiet(true);
    seam.place(-1.5, 4.5);   // me at (-1.5, 4.5) with the ball; the rival stood at (1.5, 7.5)
    for (let f = 0; f < 20; f++) PhysicsArenaMode.update(ctx, 1 / 60);
    if (sprint) PhysicsArenaMode.onInput(ctx, { t: 'button', btn: 'R1', pressed: true });
    const me = scene.getTransformNodeByName('arena_me_body')!, foe = scene.getTransformNodeByName('arena_foe_body')!;
    const phases = new Set<string>(); let poss = '';
    for (let f = 0; f < 180; f++) {
      // run at him until the bodies meet, then let go of the stick (the call, or the push, is all that is under test)
      const dx = foe.position.x - me.position.x, dz = foe.position.z - me.position.z, d = Math.hypot(dx, dz) || 1;
      const met = arenaStats(scene)!.bodyHits > 0;
      PhysicsArenaMode.onInput(ctx, { t: 'stick', side: 'L', x: met ? 0 : dx / d, y: met ? 0 : -dz / d });
      PhysicsArenaMode.update(ctx, 1 / 60);
      const s = seam.state(); phases.add(s.phase); poss = s.possession;
    }
    const st = arenaStats(scene)!;
    scene.dispose(); engine.dispose();
    return { hits: st.bodyHits, hardest: st.hardestHitMps, downs: st.knockdowns, fouls: st.fouls, phases: [...phases], poss };
  };
  if (shippedOnly) {
    // T: no override at all — the knobs at the values the game ships with (owner 2026-12-01: fouls and knockdowns "Both on")
    const d = await run(true, null);
    console.log(`     sprint, shipped defaults: knockdowns ${d.downs}, fouls ${JSON.stringify(d.fouls)}, then ${d.poss}'s ball`);
    ok('shipped defaults: the sprint into a set defender knocks him down and is a charge (arena.knockdowns and arena.fouls ON)', d.downs === 1 && d.fouls.charge === 1 && d.poss === 'foe');
    return;
  }
  const sOn = await run(true, true), sOff = await run(true, false), jOn = await run(false, true);
  setFeelOverride('arena.knockdowns', 0); setFeelOverride('arena.fouls', 0);
  console.log(`     sprint, knobs on : contacts ${sOn.hits} (hardest ${sOn.hardest.toFixed(2)} m/s), knockdowns ${sOn.downs}, fouls ${JSON.stringify(sOn.fouls)}, phases ${sOn.phases.join('/')}, then ${sOn.poss}'s ball`);
  console.log(`     sprint, knobs off: contacts ${sOff.hits} (hardest ${sOff.hardest.toFixed(2)} m/s), knockdowns ${sOff.downs}, fouls ${JSON.stringify(sOff.fouls)}, phases ${sOff.phases.join('/')}`);
  console.log(`     jog,    knobs on : contacts ${jOn.hits} (hardest ${jOn.hardest.toFixed(2)} m/s), knockdowns ${jOn.downs}, fouls ${JSON.stringify(jOn.fouls)}`);
  ok(`Havok reports the bodies meeting at about the sprint's speed (${sOn.hardest.toFixed(2)} m/s, 5–7)`, sOn.hardest >= 5 && sOn.hardest <= 7);
  ok('knobs on: the sprint into a set defender knocks him down and is a charge (his ball at the check)', sOn.downs === 1 && sOn.fouls.charge === 1 && sOn.poss === 'foe' && sOn.phases.includes('check'));
  ok('knobs off: the same sprint is only a push (no knockdown, no whistle, my ball still)', sOff.hits >= 1 && sOff.downs === 0 && Object.keys(sOff.fouls).length === 0 && sOff.poss === 'me');
  ok(`a jog into him (${jOn.hardest.toFixed(2)} m/s) is only a push: no knockdown, no whistle (the shipped hoops' foul-grade gate)`, jOn.hits >= 1 && jOn.downs === 0 && Object.keys(jOn.fouls).length === 0);
}

/** T. The owner's switch flips (2026-12-01): each takes effect at the SHIPPED default (no override), and its 0 restores the before. */
async function ownerSwitches(B: typeof import('@babylonjs/core')) {
  const { setFeelUser, setFeelSession, setFeelOverride, resetAllFeelOverrides } = await import('../lib/feel-panel/feel');
  setFeelUser(true); setFeelSession(null); resetAllFeelOverrides();
  const { PhysicsArenaMode } = await import('../lib/babylon/modes/PhysicsArenaMode');
  const { PhysicsArena3v3Mode } = await import('../lib/babylon/modes/PhysicsArena3v3Mode');
  const { PhysicsArenaSoccerMode } = await import('../lib/babylon/modes/PhysicsArenaSoccerMode');
  type Loadable = { load: (ctx: never) => Promise<unknown> };
  /** Load a mode on a NullEngine and read what it mounted. */
  const mount = async (mode: Loadable, read: (sc: InstanceType<typeof B.Scene>) => Record<string, number>) => {
    const engine = new B.NullEngine(); engine.getDeltaTime = () => 1000 / 60;
    const scene = new B.Scene(engine);
    const camera = new B.UniversalCamera('camT', new B.Vector3(0, 3, 12), scene);
    const dir = { mode: 'follow', suspended: false, stickWorldLatched: (x: number, y: number) => new B.Vector3(x, 0, -y), look: () => {}, update: () => {}, snapTo: () => {} };
    const ctx = { scene, camera, camDirector: dir, heroRef: { current: null }, objectiveRef: { current: null }, setHud: () => {}, card: () => {} } as never;
    await mode.load(ctx);
    const out = read(scene);
    scene.dispose(); engine.dispose();
    return out;
  };
  const hands = (sc: InstanceType<typeof B.Scene>) => sc.transformNodes.filter((n) => n.name.startsWith('arena_hand_')).length;
  const has = (sc: InstanceType<typeof B.Scene>, name: string) => (sc.getMeshByName(name) ? 1 : 0);
  const read1 = (sc: InstanceType<typeof B.Scene>) => ({ hands: hands(sc), apron: has(sc, 'arena_set_apron') });
  const read3 = (sc: InstanceType<typeof B.Scene>) => ({ hands: hands(sc), apron: has(sc, 'arena_set_apron'), rings: has(sc, '__arena_ring_0') + has(sc, '__arena_ring_1') });
  const readS = (sc: InstanceType<typeof B.Scene>) => ({ apron: has(sc, 'soccer_apron') });
  const d1 = await mount(PhysicsArenaMode, read1), d3 = await mount(PhysicsArena3v3Mode, read3), dS = await mount(PhysicsArenaSoccerMode, readS);
  for (const k of ['arena.physicsHands', 'arena.setV1', 'arena.teamRings', 'arena.soccerApron']) setFeelOverride(k, 0);
  const o1 = await mount(PhysicsArenaMode, read1), o3 = await mount(PhysicsArena3v3Mode, read3), oS = await mount(PhysicsArenaSoccerMode, readS);
  resetAllFeelOverrides();
  console.log(`     shipped: 1v1 ${JSON.stringify(d1)}, 3v3 ${JSON.stringify(d3)}, soccer ${JSON.stringify(dS)}; each knob at 0: 1v1 ${JSON.stringify(o1)}, 3v3 ${JSON.stringify(o3)}, soccer ${JSON.stringify(oS)}`);
  ok('arena.physicsHands ships ON: two hand bodies a player (1v1 4, 3v3 12); at 0 none', d1.hands === 4 && d3.hands === 12 && o1.hands === 0 && o3.hands === 0);
  ok('arena.setV1 ships ON: the set (its apron) round the court in the 1v1 and the 3v3; at 0 the court alone', d1.apron === 1 && d3.apron === 1 && o1.apron === 0 && o3.apron === 0);
  ok('arena.teamRings ships ON: a ring mesh a side in the 3v3; at 0 none', d3.rings === 2 && o3.rings === 0);
  ok('arena.soccerApron ships ON: the floor past the boards in soccer; at 0 the pitch alone', dS.apron === 1 && oS.apron === 0);
  await contactDirected(B, true);
  resetAllFeelOverrides();
}

/** U. The arms: the chain's capsules meet the ball and (setting 1) the bodies; the live modes mount them and play. */
async function arms(B: typeof import('@babylonjs/core')) {
  const { ArenaPhysics } = await import('../lib/babylon/arena/arenaPhysics');
  const { setFeelUser, setFeelSession, setFeelOverride, resetAllFeelOverrides } = await import('../lib/feel-panel/feel');
  setFeelUser(true); setFeelSession(null); resetAllFeelOverrides();
  const h = 1 / 120;
  /** A bare world with one body facing +z, its right forearm held out level in front (hand 0.62 m out at 1.25 m). */
  const rig = async (bodies: boolean) => {
    const engine = new B.NullEngine(); const scene = new B.Scene(engine);
    const world = await ArenaPhysics.create(scene, { hoop: false });
    const node = new B.TransformNode('armsU_a', scene); node.position.set(0, 0, 4);
    const pl = world.addPlayer('a', node);
    const hands = world.addHands(pl); world.addArms(hands, bodies);
    const hand = { x: 0.2, y: 1.25, z: 4.62 };
    hands.target({ x: -0.3, y: 0.85, z: 4.05 }, hand, false, 0);
    for (let i = 0; i < 30; i++) world.step(h);
    return { engine, scene, world, pl, hand };
  };
  // the ball dropped on the forearm (between the elbow and the hand), not on the hand
  {
    const { engine, scene, world, hand } = await rig(true);
    world.drainContacts();
    world.ball.teleport({ x: 0.2, y: 2.2, z: 4.4 });
    let armHit = false, handHit = false;
    // until it first meets the floor (where it lands says where the arm sent it)
    for (let i = 0; i < 120 && world.ball.pos.y > 0.2; i++) { world.step(h); for (const c of world.drainContacts()) { if (c.arm) armHit = true; if (c.hand) handHit = true; } }
    const off = world.ball.pos;
    console.log(`     a ball dropped on the forearm: arm contact ${armHit}, hand contact ${handHit}; it reached the floor at x ${off.x.toFixed(2)} z ${off.z.toFixed(2)} (dropped at x 0.20 z 4.40; the hand at z ${hand.z})`);
    const moved = Math.hypot(off.x - 0.2, off.z - 4.4);
    ok(`a ball dropped on a forearm held out is met by the arm (its contact read as the arm's, not the hand's) and turned off its line (${moved.toFixed(2)} m)`, armHit && !handHit && moved > 0.2);
    world.dispose(); scene.dispose(); engine.dispose();
  }
  // a body run into the arm held out: setting 1 reports the pair's contact before the torsos meet; setting 2 lets him through
  for (const bodies of [true, false]) {
    const { engine, scene, world } = await rig(bodies);
    const node = new B.TransformNode('armsU_b', scene); node.position.set(2.5, 0, 4.55);
    const other = world.addPlayer('b', node);
    other.teleport({ x: 2.5, y: 0, z: 4.55 });
    let first: { limb?: boolean; gap: number } | null = null;
    for (let i = 0; i < 160 && !first; i++) {
      world.step(h, (hh) => other.drive(-3, 0, hh, 60));
      const c = world.drainBodyContacts()[0];
      if (c) first = { limb: c.limb, gap: Math.hypot(node.position.x - 0, node.position.z - 4) };
    }
    const tag = bodies ? 'setting 1 (ball and bodies)' : 'setting 2 (ball only)';
    console.log(`     ${tag}: first contact ${first ? `${first.limb ? 'arm-first' : 'torso'} with the bodies ${first.gap.toFixed(2)} m apart` : 'none'}`);
    if (bodies) ok('setting 1: a body running into an arm held out is the pair\'s contact, arm first, before the torsos meet (> 0.65 m apart)', !!first && first.limb === true && first.gap > 0.65);
    else ok('setting 2: the arm lets the body through; the first contact is the torsos\' (about 0.6 m apart)', !!first && !first.limb && first.gap < 0.65);
    world.dispose(); scene.dispose(); engine.dispose();
  }
  // the live modes mount them and play (a minute each, the shipped switches otherwise)
  const { PhysicsArenaMode, arenaStats } = await import('../lib/babylon/modes/PhysicsArenaMode');
  const { PhysicsArena3v3Mode, arena3v3Stats } = await import('../lib/babylon/modes/PhysicsArena3v3Mode');
  for (const setting of [1, 2]) {
    setFeelOverride('arena.physicsArms', setting);
    for (const [name, mode, stats] of [['1v1', PhysicsArenaMode, arenaStats], ['3v3', PhysicsArena3v3Mode, arena3v3Stats]] as const) {
      const engine = new B.NullEngine(); engine.getDeltaTime = () => 1000 / 60;
      const scene = new B.Scene(engine);
      const camera = new B.UniversalCamera('camU', new B.Vector3(0, 3, 12), scene);
      const dir = { mode: 'follow', suspended: false, stickWorldLatched: (x: number, y: number) => new B.Vector3(x, 0, -y), look: () => {}, update: () => {}, snapTo: () => {}, forwardFlatToRef: (o: InstanceType<typeof B.Vector3>) => o.set(0, 0, -1) };
      const ctx = { scene, camera, camDirector: dir, heroRef: { current: null }, objectiveRef: { current: null }, setHud: () => {}, card: () => {} } as never;
      let threw: unknown = null;
      try {
        await (mode as { load: (c: never) => Promise<void> }).load(ctx);
        for (let f = 0; f < 60 * 60; f++) (mode as { update: (c: never, dt: number) => void }).update(ctx, 1 / 60);
      } catch (e) { threw = e; console.error(e); }
      const armsN = scene.transformNodes.filter((n) => n.name.startsWith('arena_limb_')).length;
      const st = (stats as (s: unknown) => { bodyHits: number; limbHits: number } | null)(scene);
      const want = name === '1v1' ? 8 : 24;
      ok(`arms ${setting}: the ${name} mounts ${armsN} arm bodies (${want}) and plays a minute without a throw (body contacts ${st?.bodyHits}, arm-first ${st?.limbHits})`, threw === null && armsN === want && !!st && (setting === 1 || st.limbHits === 0));
      scene.dispose(); engine.dispose();
    }
  }
  resetAllFeelOverrides();
}

/** V. The floor gather: a directed roll to the feet in the 1v1, and the all-AI 3v3 three minutes with and without it. */
async function floorGather(B: typeof import('@babylonjs/core')) {
  const { setFeelUser, setFeelSession, setFeelOverride, resetAllFeelOverrides } = await import('../lib/feel-panel/feel');
  setFeelUser(true); setFeelSession(null);
  const mk = (n: string) => {
    const engine = new B.NullEngine(); engine.getDeltaTime = () => 1000 / 60;
    const scene = new B.Scene(engine);
    const camera = new B.UniversalCamera(n, new B.Vector3(0, 3, 12), scene);
    const hud: Record<string, unknown> = {};
    const dir = { mode: 'follow', suspended: false, stickWorldLatched: (x: number, y: number) => new B.Vector3(x, 0, -y), look: () => {}, update: () => {}, snapTo: () => {}, forwardFlatToRef: (o: InstanceType<typeof B.Vector3>) => o.set(0, 0, -1) };
    const ctx = { scene, camera, camDirector: dir, heroRef: { current: null }, objectiveRef: { current: null }, setHud: (u: Record<string, unknown>) => Object.assign(hud, u), card: () => {} } as never;
    return { engine, scene, hud, ctx };
  };
  const { PhysicsArenaMode, arenaSeam } = await import('../lib/babylon/modes/PhysicsArenaMode');
  const roll = async (gather: number) => {
    resetAllFeelOverrides(); setFeelOverride('arena.floorGather', gather);
    const { engine, scene, ctx } = mk('camV1');
    await PhysicsArenaMode.load(ctx);
    const seam = arenaSeam(scene) as unknown as { place: (x: number, z: number) => void; quiet: (on: boolean) => void; rollLoose: (x: number, z: number, vx: number, vz: number) => void; state: () => { handler: string | null; ball: string; ballPos: P3 } };
    seam.quiet(true);
    seam.place(0, 5);
    for (let f = 0; f < 10; f++) PhysicsArenaMode.update(ctx, 1 / 60);
    seam.rollLoose(2.2, 5, -2.2, 0);   // along the floor at his feet, from his side
    let low = Infinity, got: string | null = null;
    for (let f = 0; f < 120 && !got; f++) { PhysicsArenaMode.update(ctx, 1 / 60); const s = seam.state(); low = Math.min(low, s.ballPos.y); got = s.handler; }
    scene.dispose(); engine.dispose();
    return { got, low };
  };
  const on = await roll(1), off = await roll(0);
  console.log(`     a ball rolled to his feet (lowest centre ${on.low.toFixed(2)} m): with the fix ${on.got ?? 'nobody'}'s, without it ${off.got ?? 'nobody'}'s`);
  ok('a ball rolling along the floor to a body\'s feet is his with arena.floorGather (and was nobody\'s without it)', on.got === 'me' && off.got === null && on.low < 0.2);
  // the all-AI 3v3, three minutes each way
  const { PhysicsArena3v3Mode, arena3v3Stats, arena3v3Autoplay } = await import('../lib/babylon/modes/PhysicsArena3v3Mode');
  const ai = async (gather: number) => {
    resetAllFeelOverrides(); setFeelOverride('arena.floorGather', gather);
    const { engine, scene, ctx } = mk('camV3');
    await PhysicsArena3v3Mode.load(ctx);
    arena3v3Autoplay(scene, 1001);
    let threw: unknown = null;
    try { for (let f = 0; f < 60 * 180; f++) PhysicsArena3v3Mode.update(ctx, 1 / 60); } catch (e) { threw = e; }
    const st = arena3v3Stats(scene)!;
    scene.dispose(); engine.dispose();
    return { threw, shots: st.shots.home + st.shots.away, makes: st.makes.home + st.makes.away, oob: st.outOfBounds };
  };
  const g1 = await ai(1), g0 = await ai(0);
  console.log(`     all-AI 3v3, three minutes: without the fix ${g0.shots} shots, ${g0.makes} makes, ${g0.oob} out of bounds; with it ${g1.shots} shots, ${g1.makes} makes, ${g1.oob} out of bounds`);
  ok(`the all-AI 3v3 plays with the fix: shots (${g1.shots} ≥ 10) and makes (${g1.makes} ≥ 2), out of bounds at most half of before (${g1.oob} vs ${g0.oob})`, g1.threw === null && g1.shots >= 10 && g1.makes >= 2 && g1.oob * 2 <= g0.oob);
  resetAllFeelOverrides();
}

async function threePoint(B: typeof import('@babylonjs/core')) {
  const { rackSpot, RACKS, PhysicsArena3ptMode, arena3Stats } = await import('../lib/babylon/modes/PhysicsArena3ptMode');
  const w = await makeWorld();
  let g = 0, b = 0, n = 0;
  for (const seed of [11, 12, 13]) {
    const rng = seeded(seed);
    for (let i = 0; i < RACKS.length; i++) for (let k = 0; k < 4; k++) {
      const feet = rackSpot(i);
      g += +runShot(w.world, { feet, offsetSec: (rng.next() * 2 - 1) * 0.025 }, rng.normal, 2.2).made;
      b += +runShot(w.world, { feet, offsetSec: (rng.next() < 0.5 ? -1 : 1) * (0.1 + rng.next() * 0.06) }, rng.normal, 2.2).made;
      n++;
    }
  }
  w.dispose();
  const gp = (100 * g) / n, bp = (100 * b) / n;
  ok(`from the racks a good release makes ${g}/${n} = ${gp.toFixed(0)}% (≥ 50%), a bad one ${b}/${n} = ${bp.toFixed(0)}% (≤ 20%)`, gp >= 50 && bp <= 20);
  // the mode's own loop: a whole contest, each ball let go at the top of the jump
  const engine = new B.NullEngine();
  engine.getDeltaTime = () => 1000 / 60;
  const scene = new B.Scene(engine);
  const camera = new B.UniversalCamera('cam3', new B.Vector3(0, 3, 12), scene);
  const hud: Record<string, unknown> = {};
  const dir = { mode: 'follow', suspended: false, look: () => {}, update: () => {}, snapTo: () => {} };
  const cards: Card[] = [];
  const ctx = { scene, camera, camDirector: dir, heroRef: { current: null }, objectiveRef: { current: null }, setHud: (u: Record<string, unknown>) => Object.assign(hud, u),
    card: (outcome: string, score: number, stats: Record<string, number>, detail: Card['detail']) => { cards.push({ outcome, score, stats, detail }); } } as never;
  let threw: unknown = null, finished = false, downAt = -1;
  try {
    await PhysicsArena3ptMode.load(ctx);
    for (let f = 0; f < 60 * 75 && !finished; f++) {
      const t = f / 60;
      if (downAt < 0 && f % 45 === 0) { PhysicsArena3ptMode.onInput(ctx, { t: 'button', btn: 'X', pressed: true }); downAt = t; }
      if (downAt >= 0 && t - downAt > 0.46) { PhysicsArena3ptMode.onInput(ctx, { t: 'button', btn: 'X', pressed: false }); downAt = -1; }
      PhysicsArena3ptMode.update(ctx, 1 / 60);
      if (arena3Stats(scene)?.done) finished = true;
    }
  } catch (e) { threw = e; console.error(e); }
  const st = arena3Stats(scene);
  console.log(`     contest: ${st?.score} points, ${st?.makes} of ${st?.shots}`);
  ok('a whole contest ran without a throw and finished', threw === null && finished);
  ok('all 25 balls were shot, and some went in (scored by the ball through the hoop)', !!st && st.shots === 25 && st.makes > 0 && st.makes < 25);
  // the final's pause, then the card (the page posts it) and the racks again
  const finalScore = st?.score ?? -1;
  for (let f = 0; f < 60 * 6 && !cards.length; f++) PhysicsArena3ptMode.update(ctx, 1 / 60);
  ok('the final is handed to the page with the score it showed', cards.length === 1 && cards[0].score === finalScore);
  cardsRebuild('', 'arenaThreePoint', cards, 90);
  scene.dispose(); engine.dispose();
}

main().catch((e) => { console.error(e); process.exit(1); });
