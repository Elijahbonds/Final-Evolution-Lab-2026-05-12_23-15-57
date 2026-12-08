// lane/game-ai-teams: the HEADLESS measure of "smarter teams" (owner pick 2026-12-07). The loops are scripts/probes/hoops-gap/rival-sim.mts
// and rival-sim-3v3.mts (the real brains and modules, the rig's bot defender: the hero's DribbleController steered in front of the man with
// the ball, a poke every 0.6–1.6 s inside 1.6 m at 50 %, a block jump 220 ms after the gather), copied here so this lane adds the reads the
// brief asks for without editing a file other lanes measure with:
//   1v1 — points a possession (the expected value: each shot's make chance × its points; an unblocked dunk at contestDrive's chance),
//         stops (possessions that score nothing, expected), steals, blocks, and the SHOT MIX (at the rim / floater / pull-up / out of a
//         post-up; threes; possessions with an open drive).
//   3v3 — the same, plus ASSISTS (a shot off a team-mate's pass: count and expected makes), SCREENS SET (a screener planted), CUTS (started,
//         and passes to a cutter), SPACING (the mean of the smallest gap between the three attackers, and the off-ball men's mean distance
//         from the ball, while the ball is held) and HELP (my team-mates' frames on the 'help' job, the share of their frames).
// Defenders: `bot` (the rig's: 1.0 m in front, no lag), `sag` (2.2 m off, 220 ms late — a human who gives the jumper), `crowd` (0.6 m: in
// his chest, 220 ms late); `sagset` / `crowdset` the same without the reach (patient). FEEL='{"hoops.rivalHabitOn":1}' sets knobs, as rival-sim does.
//   npx tsx scripts/probes/ai-teams/teams-sim.mts --mode 1v1|3v3 --tier pro --def bot --seeds 7,11,13,17,23 --n 150 [--json out.json]
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const { setFeelUser, setFeelSession, setFeelOverride } = await import(APP + '/lib/feel-panel/feel.ts');
const core = await import(APP + '/lib/babylon/core/BasketballCore.ts');
const { AttackerBrain, DribbleController, DefenderBrain, TeammateBrain, STEAL_EXPOSURE_MIN, isThree, DUNK_PCT } = core;
const { RivalKit } = await import(APP + '/lib/babylon/hoops/rivalOffense.ts');
const { AiMover } = await import(APP + '/lib/babylon/core/AiMovement.ts');
const { meetsRelease, releaseFrom } = await import(APP + '/lib/babylon/hoops/blocks.ts');
const { contestFrom, contestOn, closingSpeed } = await import(APP + '/lib/babylon/hoops/contest.ts');
const { expectedMake } = await import(APP + '/lib/babylon/core/SharedShot.ts');
const { contestDrive } = await import(APP + '/lib/babylon/core/HoopsMoves.ts');
const RB = await import(APP + '/lib/babylon/hoops/rulebook.ts');
const rules = await import(APP + '/lib/babylon/modes/threevthreeRules.ts');
const { THREEV_TIER, catchAndShoot, openness, rivalReleasePct, rivalPoints, SWING_PICK_M } = rules;
const { assignMateMarks, foeSpaceAngle } = await import(APP + '/lib/babylon/core/PossessionSwap.ts');
const { TeamOffense3v3 } = await import(APP + '/lib/babylon/hoops/teamOffense3v3.ts');
const { CUT_LEVEL, SPACE_TIER } = await import(APP + '/lib/babylon/hoops/offballTeamwork.ts');
const { driveStrip } = await import(APP + '/lib/babylon/hoops/steals.ts');
const { driveIntent } = await import(APP + '/lib/babylon/core/DriveLine.ts');
const { Vector3 } = await import('@babylonjs/core');

setFeelUser(true); setFeelSession(null);
if (process.env.FEEL) { for (const [k, v] of Object.entries(JSON.parse(process.env.FEEL))) setFeelOverride(k, Number(v)); }
const arg = (k: string, d: string) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : d; };
const N = Number(arg('--n', '150'));
const MODE = arg('--mode', '1v1');
const TIERS = arg('--tier', 'pro') === 'all' ? ['rookie', 'pro', 'elite'] : arg('--tier', 'pro').split(',');
const DEFS = arg('--def', 'bot').split(',');
const SEEDS = arg('--seeds', '7,11,13,17,23').split(',').map(Number);
/** `--trace K --trace-out f.json`: the K-th possession's bodies every frame (for the evidence strips), first seed, first tier and def. */
//  (`--trace 3,5,9` traces several: the file is then { "3": rows, "5": rows, … }; `--trace all` every possession)
const TRACE_ARG = arg('--trace', '-1'); const TRACE_SET = new Set(TRACE_ARG.split(',').map(Number)); const TRACE_ALL = TRACE_ARG === 'all';
const TRACE_OUT = arg('--trace-out', '');
const tracing = (p: number) => TRACE_ALL || TRACE_SET.has(p);
const traceByPoss = new Map<number, unknown[]>();
const traceRow = (p: number, row: unknown) => { let a = traceByPoss.get(p); if (!a) { a = []; traceByPoss.set(p, a); } a.push(row); };
const mkRng = (seed: number) => { let s = seed >>> 0; return () => { s += 0x6D2B79F5; let r = Math.imul(s ^ (s >>> 15), 1 | s); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; };
const DT = 1 / 60;
const RIM = new Vector3(0, 3.05, -0.6), RIM_FLOOR = new Vector3(0, 0, -0.6);
const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const d2 = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const defGap = (def: string) => (def.startsWith('sag') ? 2.2 : def.startsWith('crowd') ? 0.6 : 1.0);
const defLag = (def: string) => (def === 'bot' ? 0 : Math.round(0.22 / DT));
/** `…set` defenders never reach (hoops-gap's patient `sagset` / `humanset`): they stay in front and contest. */
const defPokes = (def: string) => !def.endsWith('set');

type Row = Record<string, number>;
const add = (r: Row, k: string, v = 1) => { r[k] = (r[k] ?? 0) + v; };

// ── 1v1 ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
function sim1v1(tier: string, def: string, seed: number): Row {
  const rng = mkRng(seed * 7919 + tier.length);
  const brain = new AttackerBrain(rng);
  const kit = new RivalKit(tier as never, rng);
  brain.useKit(kit);
  const r: Row = { n: N };
  const STEAL_RANGE = 1.6, STANDOFF = 1.0, gap = defGap(def), lag = defLag(def);
  for (let p = 0; p < N; p++) {
    brain.reset();
    const self = new Vector3(0, 0, 9.2), me = new Vector3(0, 0, 7.2);
    const mover = new AiMover(3.6); mover.stop();
    const meCtl = new DribbleController(); meCtl.setFacing(0);
    const hist: { x: number; z: number }[] = [];
    let meStun = 0, jumpAge = Infinity, nextPoke = 0.5 + rng() * 0.9, gatherSeen = -1, blocked = false, reachCd = 0;
    const acts: string[] = []; let drove = 0, droveSaid = false, end = '';
    for (let t = 0; t < 12; t += DT) {
      hist.push({ x: self.x, z: self.z });
      const seen = hist[Math.max(0, hist.length - 1 - lag)];
      const rx = RIM.x - seen.x, rz = RIM.z - seen.z, rl = Math.hypot(rx, rz) || 1;
      const gx = seen.x + rx / rl * gap, gz = seen.z + rz / rl * gap; const ex = gx - me.x, ez = gz - me.z, el = Math.hypot(ex, ez);
      const mag = meStun > 0 || jumpAge < 0.75 ? 0 : el < 0.15 ? 0 : Math.min(1, 0.3 + el);
      meCtl.update(DT, el > 1e-4 ? ex / el * mag : 0, el > 1e-4 ? -ez / el * mag : 0, false);
      me.addInPlace(meCtl.vel.scale(DT));
      meStun = Math.max(0, meStun - DT); reachCd = Math.max(0, reachCd - DT); if (jumpAge !== Infinity) jumpAge += DT;
      const dec = brain.decide(DT, self, me, RIM_FLOOR, { defenderAirborne: jumpAge !== Infinity && jumpAge < 0.6 });
      mover.observe(self, DT);
      const st = mover.track(DT, dec.wish);
      self.addInPlace(st.vel.scale(DT));
      const sx = self.x - me.x, sz = self.z - me.z, sd = Math.hypot(sx, sz);
      if (sd < STANDOFF && sd > 1e-4) { const push = (STANDOFF - sd) / 2; self.x += sx / sd * push; self.z += sz / sd * push; me.x -= sx / sd * push; me.z -= sz / sd * push; }
      if (dec.action && dec.action !== 'drive') acts.push(dec.action);
      if (dec.phase === 'drive' && !dec.contained) { drove += DT; if (!droveSaid && drove >= 0.5) { droveSaid = true; acts.push('drive'); } }
      if (tracing(p)) traceRow(p, { t: +t.toFixed(3), rival: [+self.x.toFixed(2), +self.z.toFixed(2)], def: [+me.x.toFixed(2), +me.z.toFixed(2)], phase: dec.phase, action: dec.action ?? null, shot: dec.shot ?? null, lean: +kit.habit.lean().toFixed(2), cushion: +kit.habit.cushion.toFixed(2) });
      const dd = Math.hypot(self.x - me.x, self.z - me.z);
      if (defPokes(def) && dd < 1.6 && t >= nextPoke && meStun === 0 && reachCd === 0 && jumpAge === Infinity) {
        nextPoke = t + 0.6 + rng() * 1.0;
        if (rng() < 0.5) {
          reachCd = 0.4;
          if (dd < STEAL_RANGE && dec.exposure >= STEAL_EXPOSURE_MIN && dec.phase !== 'gather' && dec.phase !== 'check') { brain.noteStolen(); end = 'steal'; break; }
          meStun = 0.45; if (dd < 2.4) brain.blowBy();
        }
      }
      if (dec.phase === 'gather' && gatherSeen < 0) gatherSeen = t;
      if (!blocked && gatherSeen >= 0 && t - gatherSeen >= 0.22 && dd < 2.4 && jumpAge === Infinity) { blocked = true; jumpAge = 0; }
      if (dec.shot) {
        const style = dec.shot; const post = acts.includes('post_up');
        if (style === 'dunk') {
          const c = contestDrive(self, new Vector3(RIM.x, 0, RIM.z + 0.5), me, meCtl.vel, dd < 1.5 ? 'poster' : 'dunk');
          add(r, 'pts', 2 * c.pct); add(r, 'makes', c.pct); add(r, 'shots'); add(r, 'rim'); add(r, 'dunk'); end = 'dunk'; break;
        }
        const toRim = RIM_FLOOR.subtract(self); toRim.y = 0; const L = toRim.length() || 1;
        const ball = releaseFrom({ x: self.x + toRim.x / L * 0.3, y: style === 'jumper' ? 1.75 : 1.7, z: self.z + toRim.z / L * 0.3 }, 0, style);
        const kind = style === 'layup' ? (post ? 'post' : 'rim') : dec.look === 'floater' ? 'floater' : post ? 'post' : 'pullup';
        add(r, 'shots'); add(r, kind);
        if (meetsRelease({ x: me.x, z: me.z, jumpAge, handsUp: false }, ball, RIM, style).hit) { add(r, 'blocks'); end = 'block'; break; }
        const one = contestFrom({ dist: dd, facingCos: 1, handUp: false, jumpAge, closeMps: closingSpeed(me, meCtl.vel, self) });
        const range = Math.hypot(self.x - RIM_FLOOR.x, self.z - RIM_FLOOR.z);
        const three = style === 'jumper' && isThree(self, RIM);
        const mk = expectedMake(style, one.contest, range, RB.aiTimingSigmaSec(tier as never), RB.skillShotOn());
        if (three) add(r, 'threes');
        add(r, 'pts', mk * (style === 'layup' ? 2 : three ? 3 : 2)); add(r, 'makes', mk); add(r, 'contestSum', one.contest);
        end = 'shot'; break;
      }
    }
    if (end === 'steal') add(r, 'steals');
    if (!end) add(r, 'capped');
    if (acts.includes('drive')) add(r, 'drovePoss');
  }
  r.habitCushion = kit.habit.cushion; r.habitLean = kit.habit.lean();
  return r;
}

// ── 3v3 ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
function sim3v3(tier: string, def: string, seed: number): Row {
  const rng = mkRng(seed * 104729 + tier.length * 31);
  const knobs = THREEV_TIER[tier as 'pro'];
  const r: Row = { n: N };
  const TELL = 0.35, HARD_GAP = 0.9, PASS_MPS = 14, gap = defGap(def), lag = defLag(def);
  const plan = new TeamOffense3v3(tier as 'pro', rules.TEAM_READS, rng);   // one planner for the game (the mode keeps one: its habit lives across possessions)
  const spacingSamples: number[] = [], offBallFromBall: number[] = [];
  let helpFrames = 0, mateFrames = 0;
  for (let p = 0; p < N; p++) {
    const foes = [0, 1, 2].map((i) => { const a = (-0.9 + i * 0.9) + (rng() - 0.5) * 0.5, rr = 2 + rng() * 3.5; return new Vector3(Math.sin(a) * rr, 0, RIM.z + Math.abs(Math.cos(a)) * rr + 0.3); });
    const mine = foes.map((f) => { const t = RIM_FLOOR.subtract(f); t.y = 0; t.normalize(); return f.add(t.scale(1.0 + rng() * 0.6)).add(new Vector3((rng() - 0.5) * 0.6, 0, 0)); });
    let hi = Math.floor(rng() * 3);
    { const t = RIM_FLOOR.subtract(foes[hi]); t.y = 0; t.normalize(); const tmp = mine[0]; const j = hi; mine[0] = mine[j]; mine[j] = tmp; mine[0] = foes[hi].add(t.scale(1.2)); }
    const meCtl = new DribbleController(); meCtl.setFacing(0);
    const foeMv = foes.map(() => new AiMover(3.8)); const mateMv = [new AiMover(4.2), new AiMover(4.2)];
    const mateBr = [new DefenderBrain(0, null, rng), new DefenderBrain(0, null, rng)];
    let offBr = foes.map((_, i) => new TeammateBrain(foeSpaceAngle(i)));
    let cutsHere = 0;
    const remark = (passer = -1) => {
      cutsHere += offBr.reduce((s, b) => s + b.cutsStarted, 0);
      const m = assignMateMarks([mine[1], mine[2]], foes, hi); mateBr.forEach((b, i) => b.setMark(m[i]));
      offBr = foes.map((_, i) => new TeammateBrain(foeSpaceAngle(i)));
      for (const b of offBr) { b.cutLevel = CUT_LEVEL[tier as 'pro']; b.spaces = SPACE_TIER[tier as 'pro']; }
      if (passer >= 0) offBr[passer].giveAndGo();   // Aware3v3's sync: the man who swung it
    };
    remark();
    plan.beginPossession();
    let passes = 0, screens = 0, screensSet = 0, assistedTouch = false;
    const screenSeen = new Set<number>();
    let meStun = 0, jumpAge = Infinity, nextPoke = 0.5 + rng() * 0.9, gatherSeen = -1, jumped = false;
    let end = ''; const seenHist: InstanceType<typeof Vector3>[] = [];
    let touch: { kind: 'plan' | 'cs'; t: number; tell?: string | null } | null = null;
    let flight: { from: typeof foes[0]; to: typeof foes[0]; ti: number; t: number; T: number } | null = null;
    let screenIdx = -1;
    const others = () => [0, 1, 2].filter((i) => i !== hi);
    const startTouch = (fresh: boolean) => {
      const intent = driveIntent({ defenderSet: meCtl.vel.length() < 0.6, aggression: 1, roll: rng });
      assistedTouch = !fresh;
      if (!fresh && catchAndShoot(openness(foes[hi], mine), d2(foes[hi], RIM_FLOOR), knobs, rng())) { touch = { kind: 'cs', t: 0 }; return; }
      plan.beginTouch({ fresh, intent }); touch = { kind: 'plan', t: 0 }; screenIdx = -1;
    };
    startTouch(true);
    const decideFinish = (): 'dunk' | 'layup' | 'jumper' => {
      const near = Math.min(...mine.map((m) => d2(m, foes[hi])));
      const open = near > 1.6 || (near > 1.6 * 0.69 && rng() < 0.5);
      if (open && rng() < 0.55) return 'dunk';
      return open || d2(foes[hi], RIM_FLOOR) < 2.4 ? 'layup' : 'jumper';
    };
    const release = (style: 'dunk' | 'layup' | 'jumper', pullUp: boolean) => {
      const sh = foes[hi];
      add(r, 'shots'); if (assistedTouch) add(r, 'assistedShots');
      if (style === 'dunk') { const mk = DUNK_PCT.dunk; add(r, 'rim'); add(r, 'pts', 2 * mk); add(r, 'makes', mk); if (assistedTouch) add(r, 'assists', mk); end = 'dunk'; return; }
      const toRim = RIM_FLOOR.subtract(sh); toRim.y = 0; const L = toRim.length() || 1;
      const ball = releaseFrom({ x: sh.x + toRim.x / L * 0.3, y: style === 'jumper' ? 1.75 : 1.7, z: sh.z + toRim.z / L * 0.3 }, 0, style);
      add(r, style === 'layup' ? 'rim' : pullUp ? 'catchShoot' : 'pullup');
      if (meetsRelease({ x: mine[0].x, z: mine[0].z, jumpAge, handsUp: false }, ball, RIM, style).hit) { add(r, 'blocks'); end = 'block'; return; }
      const c = contestOn(mine.map((m, i) => ({ dist: d2(m, sh), facingCos: 1, handUp: false, jumpAge: i === 0 ? jumpAge : Infinity, closeMps: i === 0 ? closingSpeed(m, meCtl.vel, sh) : 0 })));
      const pct = RB.aiSharedShotOn() ? expectedMake(style, c.contest, d2(sh, RIM_FLOOR), RB.aiTimingSigmaSec(tier as never), RB.skillShotOn())
        : rivalReleasePct({ style, pullUp, distToRim: d2(sh, RIM_FLOOR), defenseFactor: c.contest, ground: 0, mistake: 1 }, knobs);
      const three = style !== 'layup' && isThree(sh, RIM); if (three) add(r, 'threes');
      add(r, 'pts', pct * rivalPoints(style, three)); add(r, 'makes', pct); add(r, 'contestSum', c.contest);
      if (assistedTouch) add(r, 'assists', pct);
      end = 'shot';
    };
    for (let t = 0; t < 30 && !end; t += DT) {
      const H = foes[hi];
      seenHist.push((flight ? flight.to : H).clone()); if (seenHist.length > 120) seenHist.shift();
      const seenH = seenHist[Math.max(0, seenHist.length - 1 - lag)];
      const rx = RIM.x - seenH.x, rz = RIM.z - seenH.z, rl = Math.hypot(rx, rz) || 1;
      const gx = seenH.x + rx / rl * gap, gz = seenH.z + rz / rl * gap; const ex = gx - mine[0].x, ez = gz - mine[0].z, el = Math.hypot(ex, ez);
      const mag = meStun > 0 || jumpAge < 0.75 ? 0 : el < 0.15 ? 0 : Math.min(1, 0.3 + el);
      meCtl.update(DT, el > 1e-4 ? ex / el * mag : 0, el > 1e-4 ? -ez / el * mag : 0, false);
      mine[0].addInPlace(meCtl.vel.scale(DT));
      meStun = Math.max(0, meStun - DT); if (jumpAge !== Infinity) jumpAge += DT;
      const ballAt = flight ? flight.from.add(flight.to.subtract(flight.from).scale(Math.min(1, flight.t / flight.T))) : H;
      for (let i = 0; i < 2; i++) { const it = mateBr[i].decide(DT, mine[i + 1], ballAt, RIM, mine, foes); const st = mateMv[i].stepIntent(DT, it); mine[i + 1].addInPlace(st.vel.scale(DT)); mateFrames++; if (mateBr[i].job === 'help') helpFrames++; }
      for (let i = 0; i < 3; i++) {
        if (i === hi && !flight) continue;
        const it = offBr[i].decide(DT, foes[i], ballAt, RIM, foes, mine);
        foeMv[i].observe(foes[i], DT);
        const st = foeMv[i].stepIntent(DT, it); foes[i].addInPlace(st.vel.scale(DT));
        const cb = offBr[i].cut; if (cb && cb.t === 0) add(r, 'cut_' + cb.kind);
      }
      if (screenIdx >= 0) { const sb = offBr[others()[screenIdx]]; if (sb && sb.screen.phase === 'set' && !screenSeen.has(screens)) { screenSeen.add(screens); screensSet++; } }
      if (!flight) {
        // spacing while the ball is held: the smallest gap between the three, and the off-ball men's distance from the ball
        const g = Math.min(d2(foes[0], foes[1]), d2(foes[0], foes[2]), d2(foes[1], foes[2])); spacingSamples.push(g);
        for (const i of others()) offBallFromBall.push(d2(foes[i], H));
      }
      if (flight) {
        flight.t += DT;
        const b = flight.from.add(flight.to.subtract(flight.from).scale(Math.min(1, flight.t / flight.T)));
        if (flight.t > 0.12 && mine.some((m) => d2(m, b) < SWING_PICK_M)) { add(r, 'picks'); end = 'pick'; break; }
        if (flight.t >= flight.T) { const passer = hi; hi = flight.ti; flight = null; remark(passer); startTouch(false); }
      } else if (touch) {
        touch.t += DT;
        let gatherNow = false, phase: 'drive' | 'gather' | 'check' = 'drive', brainExp: number | undefined;
        if (touch.kind === 'cs') { phase = touch.t >= 0.15 ? 'gather' : 'check'; if (touch.t >= TELL + 0.15) { release('jumper', true); break; } }
        else {
          const oth = others();
          const view = { handler: H, handlerVel: foeMv[hi].vel, mates: oth.map((i) => foes[i]), defenders: mine, rim: RIM_FLOOR,
            screen: screenIdx >= 0 ? { idx: screenIdx, phase: offBr[oth[screenIdx]].screen.phase, at: foes[oth[screenIdx]] } : null,
            mateCutting: oth.map((i) => offBr[i].job === 'cut') };   // the mode's view: who is on a cut (Aware3v3's job)
          foeMv[hi].observe(H, DT);
          const cutBefore = plan.cutPasses;
          const s = plan.step(DT, view);
          if (s.callScreen >= 0) { screenIdx = s.callScreen; screens++; offBr[oth[screenIdx]].setJob('screen'); }
          if (s.pass >= 0) {
            const ti = oth[s.pass]; plan.notePass(); passes++; if (plan.cutPasses > cutBefore) add(r, 'cutPasses');
            // the pass is LED (the mode's leadPoint): to where he will be at the catch
            const v = foeMv[ti].vel; let to = foes[ti].clone();
            for (let k = 0; k < 3; k++) { const T = d2(H, to) / PASS_MPS; to = new Vector3(foes[ti].x + v.x * T, 0, foes[ti].z + v.z * T); }
            flight = { from: H.clone(), to, ti, t: 0, T: d2(H, to) / PASS_MPS }; continue;
          }
          const st = foeMv[hi].track(DT, s.wish); H.addInPlace(st.vel.scale(DT));
          phase = s.phase === 'gather' || s.phase === 'done' ? 'gather' : 'drive'; brainExp = s.exposure;
          gatherNow = !!s.gather;
          if (s.release) { const p2 = plan.gatherFor === 'pullup' ? 'jumper' : (touch.tell as 'dunk' | 'layup' | 'jumper'); release(p2 ?? 'layup', false); break; }
          if (gatherNow) touch.tell = plan.gatherFor === 'pullup' ? 'jumper' : decideFinish();
        }
        const dd = d2(mine[0], H);
        if ((gatherNow || phase === 'gather') && gatherSeen < 0) gatherSeen = t;
        if (!jumped && gatherSeen >= 0 && t - gatherSeen >= 0.22 && dd < 2.4) { jumped = true; jumpAge = 0; }
        if (defPokes(def) && dd < 1.6 && t >= nextPoke && meStun === 0 && jumpAge === Infinity) {
          nextPoke = t + 0.6 + rng() * 1.0;
          if (rng() < 0.5) {
            const v = foeMv[hi].vel;
            const rr = driveStrip({ brainExposure01: brainExp, moveExposed01: 0, velX: v.x, velZ: v.z, toRimX: RIM.x - H.x, toRimZ: RIM.z - H.z, phase: touch.kind === 'cs' ? 'check' : phase, bumpAge: Infinity, dist: dd });
            if (rr.connects) { add(r, 'steals'); end = 'steal'; break; } else meStun = 0.45;
          }
        }
      }
      const all = [...mine, ...foes];
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
        const a = all[i], b = all[j]; const dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz);
        if (d < HARD_GAP && d > 1e-4) { const push = (HARD_GAP - d) / 2; a.x += dx / d * push; a.z += dz / d * push; b.x -= dx / d * push; b.z -= dz / d * push; }
      }
      if (tracing(p)) {
        const bAt = flight ? flight.from.add(flight.to.subtract(flight.from).scale(Math.min(1, flight.t / flight.T))) : foes[hi];
        traceRow(p, { t: +t.toFixed(3), foes: foes.map((f) => [+f.x.toFixed(2), +f.z.toFixed(2)]), mine: mine.map((m) => [+m.x.toFixed(2), +m.z.toFixed(2)]), hi, ball: [+bAt.x.toFixed(2), +bAt.z.toFixed(2)], flying: !!flight,
          jobs: offBr.map((b) => b.job), screen: offBr.map((b) => b.screen.phase), mateJobs: mateBr.map((b) => b.job), phase: plan.phaseNow, end, cutPasses: r.cutPasses ?? 0, shots: r.shots ?? 0 });
      }
    }
    if (!end) add(r, 'capped');
    cutsHere += offBr.reduce((s, b) => s + b.cutsStarted, 0);
    add(r, 'passes', passes); add(r, 'screensCalled', screens); add(r, 'screensSet', screensSet); add(r, 'cuts', cutsHere);
  }
  r.spacingMinGap = mean(spacingSamples); r.offBallFromBall = mean(offBallFromBall); r.helpShare = helpFrames / Math.max(1, mateFrames);
  r.habitCushion = plan.habit.cushion; r.habitLean = plan.habit.lean();
  return r;
}

// ── run and summarise ────────────────────────────────────────────────────────────────────────────────────────────────────────
const OUT: Record<string, unknown> = {};
for (const tier of TIERS) for (const def of DEFS) {
  const rows = SEEDS.map((s) => (MODE === '3v3' ? sim3v3(tier, def, s) : sim1v1(tier, def, s)));
  const tot: Row = {}; for (const r of rows) for (const [k, v] of Object.entries(r)) if (Number.isFinite(v)) add(tot, k, v);
  const n = tot.n, sh = tot.shots || 1;
  const perSeedPpp = rows.map((r) => (r.pts ?? 0) / r.n);
  const sum: Record<string, number | string> = {
    mode: MODE, tier, def, poss: n,
    ptsPerPoss: +(tot.pts / n).toFixed(3), pppSeedMin: +Math.min(...perSeedPpp).toFixed(3), pppSeedMax: +Math.max(...perSeedPpp).toFixed(3),
    stopsPct: +(100 * (n - (tot.makes ?? 0)) / n).toFixed(1), steals: tot.steals ?? 0, blocks: tot.blocks ?? 0, capped: tot.capped ?? 0,
    shots: tot.shots ?? 0, rimPct: +(100 * (tot.rim ?? 0) / sh).toFixed(1), pullupPct: +(100 * (tot.pullup ?? 0) / sh).toFixed(1),
    floaterPct: +(100 * (tot.floater ?? 0) / sh).toFixed(1), postPct: +(100 * (tot.post ?? 0) / sh).toFixed(1),
    catchShootPct: +(100 * (tot.catchShoot ?? 0) / sh).toFixed(1), threesPct: +(100 * (tot.threes ?? 0) / sh).toFixed(1),
    meanContest: +((tot.contestSum ?? 0) / Math.max(1, (tot.shots ?? 0) - (tot.blocks ?? 0) - (tot.dunk ?? 0))).toFixed(2),
  };
  if (MODE === '1v1') { sum.drovePct = +(100 * (tot.drovePoss ?? 0) / n).toFixed(1); }
  else {
    sum.assistsPerPoss = +((tot.assists ?? 0) / n).toFixed(3); sum.assistedShotPct = +(100 * (tot.assistedShots ?? 0) / sh).toFixed(1);
    sum.passesPerPoss = +((tot.passes ?? 0) / n).toFixed(2); sum.screensSetPerPoss = +((tot.screensSet ?? 0) / n).toFixed(2);
    sum.cutsPerPoss = +((tot.cuts ?? 0) / n).toFixed(2); sum.cutPassesPerPoss = +((tot.cutPasses ?? 0) / n).toFixed(3); sum.picks = tot.picks ?? 0;
    sum.spacingMinGapM = +mean(rows.map((r) => r.spacingMinGap)).toFixed(2); sum.offBallFromBallM = +mean(rows.map((r) => r.offBallFromBall)).toFixed(2);
    sum.helpSharePct = +(100 * mean(rows.map((r) => r.helpShare))).toFixed(1);
    sum.cutKinds = ['backdoor', 'basket', 'give_go'].map((k) => `${k} ${((tot['cut_' + k] ?? 0) / n).toFixed(2)}`).join(', ');
  }
  sum.habitCushionM = +mean(rows.map((r) => r.habitCushion)).toFixed(2); sum.habitLean = +mean(rows.map((r) => r.habitLean)).toFixed(2);
  OUT[`${MODE}-${tier}-${def}`] = sum;
  console.log(JSON.stringify(sum));
}
if (TRACE_OUT) fs.writeFileSync(TRACE_OUT, JSON.stringify(TRACE_SET.size === 1 && !TRACE_ALL ? traceByPoss.get([...TRACE_SET][0]) ?? [] : Object.fromEntries(traceByPoss)));
const jsonOut = arg('--json', '');
if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(OUT, null, 1));
