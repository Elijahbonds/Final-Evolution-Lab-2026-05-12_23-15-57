// lane/hoops-powers: the HEADLESS measure of evolutions, rule cards and the 3v3 shot pick / odds (owner card v31 g-3v3shots). The 3v3 loop
// is lane/game-ai-teams' scripts/probes/ai-teams/teams-sim.mts sim3v3 (the real brains: TeamOffense3v3, TeammateBrain, DefenderBrain,
// AiMover, the rig's scripted on-ball defender), copied so this lane adds its reads without editing a file another lane measures with.
//
//   --sim rival  the rival team's offence against the player's side (the rig's bot defender), 120 possessions × 5 seeds a cell — the fun
//                band's own measure (points a possession: ROOKIE 0.45–0.81, PRO 0.84–1.18, ELITE 1.11–1.49). With --evo the rival team
//                carries its forms and evolves by its tier; the player's three carry theirs (a person: evolves on its own end at once).
//   --sim hero   the same possessions with the HERO's shot at the release instead of the rival's: classifyShot, then (hoops.shotSelect3v3)
//                selectShot, and (hoops.shotOdds3v3) where the man stands / the bite / the shot's price; a person's hand (σ 45 ms, absolute,
//                as scripts/probes/game-shots/odds-table.mts). Tier = the AI defence's reaction (420 / 220 / 120 ms, owner 2026-10-20).
//   --sim game   AI against AI: two teams of the tier, possession about, first to 21 (or the card's target), each with its forms and
//                evolutions; per game: points a possession, evolutions fired a player, the share of play with one on, the final margin,
//                lead changes and comebacks (won from 6 down). The "swing in close games".
//   --evo 0|1 (evolutions), --card <id> (a rule card for every game), FEEL='{"hoops.shotOdds3v3":1}' sets knobs (as teams-sim).
//   npx tsx scripts/probes/hoops-powers/powers-sim.mts --sim rival --tier all --evo 1 [--json out.json]
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const { setFeelUser, setFeelSession, setFeelOverride } = await import(APP + '/lib/feel-panel/feel.ts');
const core = await import(APP + '/lib/babylon/core/BasketballCore.ts');
const { DribbleController, DefenderBrain, TeammateBrain, isThree, DUNK_PCT, classifyShot } = core;
const { AiMover } = await import(APP + '/lib/babylon/core/AiMovement.ts');
const { meetsRelease, releaseFrom } = await import(APP + '/lib/babylon/hoops/blocks.ts');
const { contestOn, closingSpeed } = await import(APP + '/lib/babylon/hoops/contest.ts');
const SH = await import(APP + '/lib/babylon/core/SharedShot.ts');
const RB = await import(APP + '/lib/babylon/hoops/rulebook.ts');
const SS = await import(APP + '/lib/babylon/hoops/shotSelect.ts');
const { planGather } = await import(APP + '/lib/babylon/core/HoopsMoves.ts');
const rules = await import(APP + '/lib/babylon/modes/threevthreeRules.ts');
const { THREEV_TIER, catchAndShoot, openness, rivalReleasePct, rivalPoints, SWING_PICK_M } = rules;
const { assignMateMarks, foeSpaceAngle } = await import(APP + '/lib/babylon/core/PossessionSwap.ts');
const { TeamOffense3v3 } = await import(APP + '/lib/babylon/hoops/teamOffense3v3.ts');
const { CUT_LEVEL, SPACE_TIER } = await import(APP + '/lib/babylon/hoops/offballTeamwork.ts');
const { driveStrip } = await import(APP + '/lib/babylon/hoops/steals.ts');
const { driveIntent } = await import(APP + '/lib/babylon/core/DriveLine.ts');
const EVO = await import(APP + '/lib/babylon/hoops/evolutions.ts');
const RC = await import(APP + '/lib/babylon/hoops/ruleCards.ts');
const { Vector3 } = await import('@babylonjs/core');

setFeelUser(true); setFeelSession(null);
if (process.env.FEEL) { for (const [k, v] of Object.entries(JSON.parse(process.env.FEEL))) setFeelOverride(k, Number(v)); }
const arg = (k: string, d: string) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : d; };
const SIM = arg('--sim', 'rival');
const N = Number(arg('--n', SIM === 'game' ? '40' : '120'));   // possessions a seed (rival / hero) or games a seed (game)
const TIERS = arg('--tier', 'pro') === 'all' ? ['rookie', 'pro', 'elite'] : arg('--tier', 'pro').split(',');
const SEEDS = arg('--seeds', '7,11,13,17,23').split(',').map(Number);
const EVO_ON = arg('--evo', '0') === '1';
const CARD = arg('--card', '');
const card = CARD ? RC.RULE_CARDS[CARD as 'longRange'] ?? null : null;
const SIGMA_HERO = Number(arg('--sigma', '45')) / 1000;
const mkRng = (seed: number) => { let s = seed >>> 0; return () => { s += 0x6D2B79F5; let r = Math.imul(s ^ (s >>> 15), 1 | s); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; };
const DT = 1 / 60;
const RIM = new Vector3(0, 3.05, -0.6), RIM_FLOOR = new Vector3(0, 0, -0.6);
const d2 = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
type V3 = InstanceType<typeof Vector3>;
type Row = Record<string, number>;
const add = (r: Row, k: string, v = 1) => { r[k] = (r[k] ?? 0) + v; };

/** The make chance of a gaussian hand on this shot with the 3v3 odds' bite (aiRelease's meter: narrowBy(contestBiteFactor)) — SharedShot
 *  expectedMake does not take the bite, which is why this exists. */
function expMake(style: string, contest: number, distM: number, sigma: number): number {
  const bite = SS.contestBiteFactor(RB.isJumpShot(style as 'jumper'), contest, '3v3');
  if (!RB.skillShotOn()) return SH.expectedMake(style as 'jumper', contest, distM, sigma, false, 120);
  const n = 160; let sum = 0;
  for (let i = 0; i < n; i++) {
    const off = SH.normalQuantile((i + 0.5) / n) * sigma;
    const m = SH.meterFor(style as 'jumper', contest, distM, 0); if (bite !== 1) m.narrowBy(bite);
    (m as unknown as { t: number }).t = Math.max(0, Math.min(1, m.greenCenter01 + off / Math.max(1e-3, m.durationSec)));
    const q = m.release();
    sum += RB.skillVerdict({ quality: q, offsetSec: m.offsetSec, halfSec: m.greenHalfSec, finish: SH.isFinishStyle(style as 'jumper'), contest, gradeHalfSec: m.greenHalfSec }).made ? 1 : 0;
  }
  return sum / n;
}

/** The evolution state a possession plays against: who on offence / defence carries what, at what strength. */
interface EvoView {
  off: { arch: string; k: number; power: string | null }[];   // by foes index
  def: { arch: string; k: number; power: string | null }[];   // by mine index (mine[0] = the on-ball man)
}
const NO_VIEW = (): EvoView => ({ off: [0, 1, 2].map(() => ({ arch: '', k: 0, power: null })), def: [0, 1, 2].map(() => ({ arch: '', k: 0, power: null })) });

interface PossOut { pts: number; makes: number; end: string; shooter: number; passer: number; style: string; three: boolean; dunk: boolean; t: number; contest: number; counters: string[]; label: string; passes: number }

/** One possession: the rival brain's team offence (`tier`) against the rig's defence; `hero` = the release is the hero's shot. */
function possession(o: { tier: string; lagSec: number; gap: number; rng: () => number; plan: InstanceType<typeof TeamOffense3v3>; evo: EvoView; hero: boolean; mates?: boolean }): PossOut {
  const { tier, rng, plan, evo } = o;
  const knobs = THREEV_TIER[tier as 'pro'];
  const TELL = 0.35, HARD_GAP = 0.9, PASS_MPS = 14, gap = o.gap, lag = Math.round(o.lagSec / DT);
  const out: PossOut = { pts: 0, makes: 0, end: '', shooter: -1, passer: -1, style: '', three: false, dunk: false, t: 0, contest: 0, counters: [], label: '', passes: 0 };
  const foes = [0, 1, 2].map((i) => { const a = (-0.9 + i * 0.9) + (rng() - 0.5) * 0.5, rr = 2 + rng() * 3.5; return new Vector3(Math.sin(a) * rr, 0, RIM.z + Math.abs(Math.cos(a)) * rr + 0.3); });
  const mine = foes.map((f) => { const t = RIM_FLOOR.subtract(f); t.y = 0; t.normalize(); return f.add(t.scale(1.0 + rng() * 0.6)).add(new Vector3((rng() - 0.5) * 0.6, 0, 0)); });
  let hi = Math.floor(rng() * 3);
  { const t = RIM_FLOOR.subtract(foes[hi]); t.y = 0; t.normalize(); const tmp = mine[0]; const j = hi; mine[0] = mine[j]; mine[j] = tmp; mine[0] = foes[hi].add(t.scale(1.2)); }
  const meCtl = new DribbleController(); meCtl.setFacing(0);
  // evolutions: the on-ball man's slide (Mirror Skin) and an evolved Fast Twitch's feet (the movers' speed)
  meCtl.speedScale = evo.def[0].power === 'mirrorSkin' ? 1 + EVO.MIRROR_SLIDE * evo.def[0].k : 1;
  const foeMv = foes.map((_, i) => { const m = new AiMover(3.8); const f = evo.off[i]; if (f.power === 'fastTwitch') m.speedScale = 1 + EVO.TWITCH_SPEED * f.k; return m; });
  const mateMv = [new AiMover(4.2), new AiMover(4.2)];
  const mateBr = [new DefenderBrain(0, null, rng), new DefenderBrain(0, null, rng)];
  let offBr = foes.map((_, i) => new TeammateBrain(foeSpaceAngle(i)));
  const remark = (passer = -1) => {
    const m = assignMateMarks([mine[1], mine[2]], foes, hi); mateBr.forEach((b, i) => b.setMark(m[i]));
    offBr = foes.map((_, i) => new TeammateBrain(foeSpaceAngle(i)));
    for (const b of offBr) { b.cutLevel = CUT_LEVEL[tier as 'pro']; b.spaces = SPACE_TIER[tier as 'pro']; }
    if (passer >= 0) offBr[passer].giveAndGo();
  };
  remark();
  plan.beginPossession();
  let assistedBy = -1;
  let meStun = 0, jumpAge = Infinity, nextPoke = 0.5 + rng() * 0.9, gatherSeen = -1, jumped = false;
  const seenHist: V3[] = [];
  let touch: { kind: 'plan' | 'cs'; t: number; tell?: string | null } | null = null;
  let flight: { from: V3; to: V3; ti: number; t: number; T: number; passer: number } | null = null;
  let screenIdx = -1;
  const others = () => [0, 1, 2].filter((i) => i !== hi);
  const startTouch = (fresh: boolean) => {
    const intent = driveIntent({ defenderSet: meCtl.vel.length() < 0.6, aggression: 1, roll: rng });
    if (!fresh && catchAndShoot(openness(foes[hi], mine), d2(foes[hi], RIM_FLOOR), knobs, rng())) { touch = { kind: 'cs', t: 0 }; return; }
    if (fresh) assistedBy = -1;
    plan.beginTouch({ fresh, intent }); touch = { kind: 'plan', t: 0 }; screenIdx = -1;
  };
  startTouch(true);
  const decideFinish = (): 'dunk' | 'layup' | 'jumper' => {
    const near = Math.min(...mine.map((m) => d2(m, foes[hi])));
    const open = near > 1.6 || (near > 1.6 * 0.69 && rng() < 0.5);
    if (open && rng() < 0.55) return 'dunk';
    return open || d2(foes[hi], RIM_FLOOR) < 2.4 ? 'layup' : 'jumper';
  };
  // the defenders' evolutions on a shot: + contest (Mirror Skin on his man; Titan Shell inside the paint), + block reach (Titan Shell)
  const defAdd = (sh: V3): { contestAdd: number; reachAdd: number } => {
    let contestAdd = 0, reachAdd = 0;
    evo.def.forEach((f, i) => {
      if (!f.power || d2(mine[i], sh) > 2.4) return;
      if (f.power === 'mirrorSkin' && i === 0) contestAdd = Math.max(contestAdd, EVO.MIRROR_CONTEST * f.k);
      if (f.power === 'titanShell' && EVO.shellHolds(d2(mine[i], RIM_FLOOR))) { contestAdd = Math.max(contestAdd, EVO.SHELL_CONTEST * f.k); if (i === 0) reachAdd = EVO.SHELL_REACH_M * f.k; }
      else if (f.power === 'titanShell') out.counters.push('PULL HIM OUT');
    });
    return { contestAdd, reachAdd };
  };
  const release = (style: 'dunk' | 'layup' | 'jumper', pullUp: boolean) => {
    const sh = foes[hi]; out.shooter = hi; out.passer = assistedBy; out.style = style;
    const me = evo.off[hi], form = me.arch ? EVO.ARCHETYPES[me.arch as 'marksman'].ai : null;
    if (style === 'dunk') {
      const mk = DUNK_PCT.dunk; out.dunk = true; out.pts = RC.cardPointsFor(card, 2, true) * mk; out.makes = mk; out.end = 'dunk'; out.label = 'DUNK'; return;
    }
    const toRim = RIM_FLOOR.subtract(sh); toRim.y = 0; const L = toRim.length() || 1;
    const ball = releaseFrom({ x: sh.x + toRim.x / L * 0.3, y: style === 'jumper' ? 1.75 : 1.7, z: sh.z + toRim.z / L * 0.3 }, 0, style);
    const da = defAdd(sh);
    if (meetsRelease({ x: mine[0].x, z: mine[0].z, jumpAge, handsUp: false, reachAddM: da.reachAdd }, ball, RIM, style).hit) { out.end = 'block'; out.label = 'BLOCKED'; return; }
    const bodies = mine.map((m, i) => ({ dist: d2(m, sh), facingCos: 1, handUp: false, jumpAge: i === 0 ? jumpAge : Infinity, closeMps: i === 0 ? closingSpeed(m, meCtl.vel, sh) : 0 }));
    const distM = d2(sh, RIM_FLOOR);
    const three = style !== 'layup' && isThree(sh, RIM); out.three = three;
    if (o.hero) {
      // THE HERO'S SHOT at this squeeze: today's pick, the 3v3 pick (knob), the side read (knob), the price, a person's hand
      const vel = foeMv[hi].vel.clone(); vel.y = 0;
      const nearest = mine.reduce((b, m) => (d2(m, sh) < d2(b, sh) ? m : b), mine[0]);
      let c = contestOn(bodies).contest;
      let shot = classifyShot(sh, vel, RIM, c);
      if (style === 'layup' && !SH.isFinishStyle(shot.style)) shot = { style: 'layup', label: 'LAYUP', pctMod: 1.18, drift: 'none' } as typeof shot;
      if (style === 'jumper' && SH.isFinishStyle(shot.style) && distM > 3.4) shot = { style: 'jumper', label: 'JUMPER', pctMod: 0.95, drift: 'none' } as typeof shot;
      if (SS.shotSelectOn('3v3')) {
        const sp = vel.length(); const stick = sp > 0.3 ? { x: vel.x / sp, z: vel.z / sp } : { x: 0, z: 0 };
        const toRimN = RIM_FLOOR.subtract(sh); toRimN.y = 0; toRimN.normalize();
        const gk = shot.style === 'jumper' ? planGather(vel, sh, RIM_FLOOR, c, 0).kind : null;
        const ch = SS.selectShot({ shooter: sh, rimFloor: RIM_FLOOR, courtOut: { x: 0, z: 1 }, vel, defender: nearest, contest: c, stick, ballHand: 'right' }, shot, gk === 'stepback' || gk === 'pullup' || gk === 'set' ? gk : null);
        if (ch.pick !== 'today') { shot = ch.shot; add(heroPicks, ch.pick); }
      }
      if (RB.isJumpShot(shot.style)) c = contestOn(mine.map((m, i) => ({ ...bodies[i], sideK: SS.contestSideK(SS.frontCosOf(sh, RIM_FLOOR, m), '3v3') }))).contest;
      c = Math.min(1, c + da.contestAdd);
      const half = SH.releaseHalfSec({ style: shot.style, meterHalfSec: 0, releaseContest: c, distM, shotGreen: SS.shotTypeGreen(shot, '3v3'), odds: '3v3' });
      const free = SH.isFinishStyle(shot.style) && c < RB.freeFinishContest();
      const p = free ? 1 : RB.insideChance(half, SIGMA_HERO);
      out.pts = p * RC.cardPointsFor(card, three ? 3 : 2); out.makes = p; out.contest = c; out.end = 'shot'; out.label = shot.label; out.style = shot.style;
      return;
    }
    let c = contestOn(bodies).contest;
    c = Math.min(1, c + da.contestAdd);
    // the rival's form and evolution: a jump shot's hand (Apex Sight; Hive Link off the passer's pass), a finish's contest (Fast Twitch unless
    // walled; Titan Shell inside the paint)
    let mistake = 1;
    if (style === 'jumper') {
      if (form) mistake *= form.jumperMistake;
      if (me.power === 'apexSight') { if (EVO.apexBlinded(c, SS.frontCosOf(sh, RIM_FLOOR, mine[0]))) out.counters.push('HAND IN THE EYES'); else mistake = EVO.aiMistake(mistake, 1 + EVO.APEX_GREEN * me.k); }
      if (assistedBy >= 0 && evo.off[assistedBy].power === 'hiveLink') mistake = EVO.aiMistake(mistake, 1 + EVO.HIVE_GREEN * evo.off[assistedBy].k);
    } else {
      if (form) c *= form.finishContestK;
      if (me.power === 'fastTwitch') { const walled = EVO.twitchWalled(d2(mine[0], sh), SS.frontCosOf(sh, RIM_FLOOR, mine[0]), meCtl.vel.length()); if (walled) out.counters.push('WALL UP'); else c *= 1 - EVO.TWITCH_SHRUG * me.k; }
      if (me.power === 'titanShell' && EVO.shellHolds(distM)) c *= 1 - EVO.SHELL_FINISH * me.k;
      c = Math.max(0, Math.min(1, c));
    }
    const pct = RB.aiSharedShotOn() ? expMake(style, c, distM, RB.aiTimingSigmaSec(tier as never, mistake))
      : rivalReleasePct({ style, pullUp, distToRim: distM, defenseFactor: c, ground: 0, mistake }, knobs);
    out.pts = pct * RC.cardPointsFor(card, rivalPoints(style, three)); out.makes = pct; out.contest = c; out.end = 'shot'; out.label = style === 'layup' ? 'LAYUP' : pullUp ? 'CATCH-SHOOT' : 'PULL-UP';
  };
  let t = 0;
  let trapAt = -Infinity;   // the mode's 2 s cooldown on HIVE LINK's trap (evoCourt.tick)
  for (; t < 30 && !out.end; t += DT) {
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
    for (let i = 0; i < 2; i++) { const it = mateBr[i].decide(DT, mine[i + 1], ballAt, RIM, mine, foes); const st = mateMv[i].stepIntent(DT, it); mine[i + 1].addInPlace(st.vel.scale(DT)); }
    for (let i = 0; i < 3; i++) {
      if (i === hi && !flight) continue;
      const it = offBr[i].decide(DT, foes[i], ballAt, RIM, foes, mine);
      foeMv[i].observe(foes[i], DT);
      const st = foeMv[i].stepIntent(DT, it); foes[i].addInPlace(st.vel.scale(DT));
    }
    if (flight) {
      flight.t += DT;
      const b = flight.from.add(flight.to.subtract(flight.from).scale(Math.min(1, flight.t / flight.T)));
      const pickM = SWING_PICK_M * (evo.off[flight.passer].power === 'hiveLink' ? 1 - EVO.HIVE_PICK * evo.off[flight.passer].k : 1);
      if (flight.t > 0.12 && mine.some((m) => d2(m, b) < pickM)) { out.end = 'pick'; out.label = 'PICKED OFF'; break; }
      if (flight.t >= flight.T) { const passer = hi; hi = flight.ti; flight = null; out.passes++; assistedBy = passer; remark(passer); startTouch(false); }
    } else if (touch) {
      touch.t += DT;
      let gatherNow = false, phase: 'drive' | 'gather' | 'check' = 'drive', brainExp: number | undefined;
      if (touch.kind === 'cs') { phase = touch.t >= 0.15 ? 'gather' : 'check'; if (touch.t >= TELL + 0.15) { release('jumper', true); break; } }
      else {
        const oth = others();
        const view = { handler: H, handlerVel: foeMv[hi].vel, mates: oth.map((i) => foes[i]), defenders: mine, rim: RIM_FLOOR,
          screen: screenIdx >= 0 ? { idx: screenIdx, phase: offBr[oth[screenIdx]].screen.phase, at: foes[oth[screenIdx]] } : null,
          mateCutting: oth.map((i) => offBr[i].job === 'cut') };
        foeMv[hi].observe(H, DT);
        const s = plan.step(DT, view);
        if (s.callScreen >= 0) { screenIdx = s.callScreen; offBr[oth[screenIdx]].setJob('screen'); }
        if (s.pass >= 0) {
          const ti = oth[s.pass]; plan.notePass();
          const v = foeMv[ti].vel; let to = foes[ti].clone();
          for (let k = 0; k < 3; k++) { const T = d2(H, to) / PASS_MPS; to = new Vector3(foes[ti].x + v.x * T, 0, foes[ti].z + v.z * T); }
          flight = { from: H.clone(), to, ti, t: 0, T: d2(H, to) / PASS_MPS, passer: hi }; continue;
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
      const pokeM = 1.6 * (evo.def[0].power === 'mirrorSkin' ? 1 + EVO.MIRROR_POKE * evo.def[0].k : 1);
      if (dd < pokeM && t >= nextPoke && meStun === 0 && jumpAge === Infinity) {
        nextPoke = t + 0.6 + rng() * 1.0;
        if (rng() < 0.5) {
          const v = foeMv[hi].vel;
          const rr = driveStrip({ brainExposure01: brainExp, moveExposed01: 0, velX: v.x, velZ: v.z, toRimX: RIM.x - H.x, toRimZ: RIM.z - H.z, phase: touch.kind === 'cs' ? 'check' : phase, bumpAge: Infinity, dist: evo.def[0].power === 'mirrorSkin' ? Math.min(dd, 1.55) : dd });
          if (rr.connects) { out.end = 'steal'; out.label = 'STOLEN'; out.shooter = hi; break; } else meStun = 0.45;
        }
      }
      // HIVE LINK's counter: two of the defence on him while he holds it
      if (evo.off[hi].power === 'hiveLink' && t - trapAt >= 2 && EVO.hiveTrapped(mine.map((m) => d2(m, H)))) { trapAt = t; out.counters.push('TRAP THE BALL'); }
    }
    const all = [...mine, ...foes];
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j]; const dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz);
      if (d < HARD_GAP && d > 1e-4) { const push = (HARD_GAP - d) / 2; a.x += dx / d * push; a.z += dz / d * push; b.x -= dx / d * push; b.z -= dz / d * push; }
    }
  }
  if (!out.end) out.end = 'capped';
  out.t = t;
  return out;
}

const heroPicks: Row = {};
const LAG = { rookie: 0.42, pro: 0.22, elite: 0.12 } as Record<string, number>;   // the AI defence's reaction by tier (owner 2026-10-20)

/** The squad's view for a possession: team `offTeam` attacks. */
function viewOf(sq: InstanceType<typeof EVO.EvoSquad>, offTeam: 0 | 1, ids: string[][]): EvoView {
  const v = NO_VIEW();
  ids[offTeam].forEach((id, i) => { const s = sq.slot(id)!; v.off[i] = { arch: s.arch, k: sq.strength(id), power: sq.active(id) ? EVO.ARCHETYPES[s.arch].power : null }; });
  ids[1 - offTeam].forEach((id, i) => { const s = sq.slot(id)!; v.def[i] = { arch: s.arch, k: sq.strength(id), power: sq.active(id) ? EVO.ARCHETYPES[s.arch].power : null }; });
  return v;
}
/** After a possession: the charges (the shooter's make, the passer's assist, the on-ball man's steal / block / stop) and the counters. */
function settle(sq: InstanceType<typeof EVO.EvoSquad>, offTeam: 0 | 1, ids: string[][], o: PossOut, made: boolean, rng: () => number) {
  const offIds = ids[offTeam], defIds = ids[1 - offTeam];
  const stopK = card ? card.stopChargeK : 1;
  for (let i = 0; i < o.passes; i++) sq.passCompleted(offTeam);
  if (o.end === 'steal') { sq.charge(defIds[0], 'steal', stopK); if (o.shooter >= 0 && sq.active(offIds[o.shooter])) sq.peel(offIds[o.shooter], EVO.KNOCKBACK_SEC, 'KNOCKED BACK'); }
  else if (o.end === 'block') { sq.charge(defIds[0], 'block', stopK); if (sq.active(offIds[o.shooter])) sq.peel(offIds[o.shooter], EVO.KNOCKBACK_SEC, 'KNOCKED BACK'); }
  else if (o.end === 'pick') sq.charge(defIds[Math.floor(rng() * 3)], 'steal', stopK);
  else if (made) { sq.charge(offIds[o.shooter], o.dunk ? 'dunk' : o.three ? 'three' : 'make'); if (o.passer >= 0) sq.charge(offIds[o.passer], 'assist'); }
  else sq.charge(defIds[0], 'stop', stopK);
  for (const c of o.counters) if (c === 'TRAP THE BALL') { const h = sq.activeOf(offTeam, 'hiveLink')[0]; if (h) sq.peel(h.id, EVO.HIVE_TRAP_DRAIN_SEC, c); }
}
/** The AI's (and the player's) evolve reads at a possession's start. */
function evolveReads(sq: InstanceType<typeof EVO.EvoSquad>, offTeam: 0 | 1, score: [number, number], target: number, rng: () => number) {
  for (const s of sq.slots) {
    if (!sq.ready(s.id)) continue;
    const offence = s.team === offTeam;
    if (s.tier === 'hero') { const side = EVO.POWERS[EVO.ARCHETYPES[s.arch].power].side; if (side === 'both' || (side === 'offence') === offence) sq.activate(s.id); continue; }
    const margin = score[s.team] - score[1 - s.team];
    if (EVO.aiWantsEvolve(s.tier, EVO.ARCHETYPES[s.arch].power, { offence, margin, toWin: Math.min(target - score[0], target - score[1]), heldSec: s.heldFullSec, roll: rng() })) sq.activate(s.id);
  }
}

const OUT: Record<string, unknown> = {};
const fmt = (x: number, d = 3) => +x.toFixed(d);
for (const tier of TIERS) {
  if (SIM === 'rival' || SIM === 'hero') {
    const tot: Row = {}; const perSeed: number[] = [];
    for (const seed of SEEDS) {
      const rng = mkRng(seed * 104729 + tier.length * 31 + (SIM === 'hero' ? 7 : 0));
      const plan = new TeamOffense3v3((SIM === 'hero' ? 'pro' : tier) as 'pro', rules.TEAM_READS, rng);
      // the player's three (a person: evolves at once on its own end) and the rival three (its tier)
      // as the mode has it (EvoCourt): ONE person (his form rotates with the seed, so all five are measured) and two PRO mates on the
      // AI's read with forms the person does not hold; the rival three at the tier. (Was: three people at full strength, all
      // defensive forms — the rival's worst case, not the game.)
      const heroArch = EVO.ARCHETYPE_IDS[SEEDS.indexOf(seed) % EVO.ARCHETYPE_IDS.length];
      const theirs = EVO.aiForms(seed, 3), ours = [heroArch, ...EVO.aiForms(seed + 1, 5).filter((a) => a !== heroArch).slice(0, 2)];
      const ids = [['p0', 'p1', 'p2'], ['r0', 'r1', 'r2']];
      const sq = new EVO.EvoSquad([...ours.map((a, i) => ({ id: ids[0][i], team: 0 as const, arch: a, tier: (i === 0 ? 'hero' : 'pro') as 'pro' })), ...theirs.map((a, i) => ({ id: ids[1][i], team: 1 as const, arch: a, tier: (SIM === 'hero' ? 'hero' : tier) as 'pro' }))]);
      const offTeam = (SIM === 'hero' ? 0 : 1) as 0 | 1;
      if (SIM === 'hero') { sq.slots.forEach((s) => { if (s.team === 1) s.tier = tier as 'pro'; }); }
      let pts = 0, clock = 0;
      for (let p = 0; p < N; p++) {
        if (EVO_ON) evolveReads(sq, offTeam, [10, 10], 21, rng);
        const view = EVO_ON ? viewOf(sq, offTeam, ids) : NO_VIEW();
        if (SIM === 'hero') { view.off = view.off.map((v, i) => ({ ...v })); }
        const o = possession({ tier, lagSec: SIM === 'hero' ? LAG[tier] : 0, gap: 1.0, rng, plan, evo: view, hero: SIM === 'hero' });
        pts += o.pts; add(tot, 'pts', o.pts); add(tot, 'makes', o.makes); add(tot, 'n');
        add(tot, 'end_' + o.end); if (o.end === 'shot' || o.end === 'dunk' || o.end === 'block') { add(tot, 'shots'); add(tot, 'mix_' + o.label); if (o.three) add(tot, 'threes'); if (o.passer >= 0) add(tot, 'assisted'); }
        if (view.off.some((v) => v.power)) { add(tot, 'evoPoss'); add(tot, 'evoPts', o.pts); }
        for (const c of o.counters) add(tot, 'counter_' + c);
        if (EVO_ON) {
          const made = rng() < o.makes;
          settle(sq, offTeam, ids, o, made, rng);
          // the possessions this loop does not play (the other team's offence) still charge: a stop proxy for the defence the side plays
          // every other trip (assumption: the bot's other end is a coin flip at this tier's make rate — a stop half the time)
          if (rng() < 0.5) sq.charge(ids[offTeam][Math.floor(rng() * 3)], 'stop'); else sq.charge(ids[offTeam][Math.floor(rng() * 3)], 'make');
          sq.tick(o.t + 1.5);   // the possession and the check-up
          sq.tick(8);           // the other end's possession (not played here)
          clock += o.t + 9.5;
        }
      }
      perSeed.push(pts / N);
      for (const s of sq.slots) { add(tot, s.team === offTeam ? 'firesOff' : 'firesDef', s.fired); add(tot, s.team === offTeam ? 'secOnOff' : 'secOnDef', s.secOn); }
      add(tot, 'clock', clock);
    }
    const n = tot.n, sh = tot.shots || 1;
    const mix: Record<string, number> = {};
    for (const [k, v] of Object.entries(tot)) if (k.startsWith('mix_')) mix[k.slice(4)] = fmt(100 * v / sh, 1);
    const sum: Record<string, unknown> = {
      sim: SIM, tier, evo: EVO_ON ? 1 : 0, card: CARD || '-', poss: n,
      ptsPerPoss: fmt(tot.pts / n), pppSeedMin: fmt(Math.min(...perSeed)), pppSeedMax: fmt(Math.max(...perSeed)),
      stopsPct: fmt(100 * (n - (tot.makes ?? 0)) / n, 1), steals: tot.end_steal ?? 0, blocks: tot.end_block ?? 0, picks: tot.end_pick ?? 0, capped: tot.end_capped ?? 0,
      threesPct: fmt(100 * (tot.threes ?? 0) / sh, 1), assistedPct: fmt(100 * (tot.assisted ?? 0) / sh, 1), mix,
    };
    if (EVO_ON) {
      sum.evoPossPct = fmt(100 * (tot.evoPoss ?? 0) / n, 1); sum.pppEvolved = fmt((tot.evoPts ?? 0) / Math.max(1, tot.evoPoss ?? 0));
      sum.pppNotEvolved = fmt(((tot.pts ?? 0) - (tot.evoPts ?? 0)) / Math.max(1, n - (tot.evoPoss ?? 0)));
      sum.firesPerPlayerPer100Poss = fmt(100 * (tot.firesOff ?? 0) / 3 / n, 2);
      sum.counters = Object.fromEntries(Object.entries(tot).filter(([k]) => k.startsWith('counter_')).map(([k, v]) => [k.slice(8), v]));
    }
    if (SIM === 'hero') sum.picks3v3 = { ...heroPicks };
    for (const k of Object.keys(heroPicks)) delete heroPicks[k];
    OUT[`${SIM}-${tier}`] = sum; console.log(JSON.stringify(sum));
  } else {
    // ── AI against AI games ──
    const g: Row = {}; const margins: number[] = [];
    for (const seed of SEEDS) {
      const rng = mkRng(seed * 7919 + tier.length * 131);
      const plans = [new TeamOffense3v3(tier as 'pro', rules.TEAM_READS, rng), new TeamOffense3v3(tier as 'pro', rules.TEAM_READS, rng)];
      for (let gi = 0; gi < N; gi++) {
        const cardHere = card;
        const target = RC.cardTarget(cardHere, 21);
        const forms = [EVO.aiForms(seed * 1000 + gi, 3), EVO.aiForms(seed * 1000 + gi + 500, 3)];
        const ids = [['a0', 'a1', 'a2'], ['b0', 'b1', 'b2']];
        const sq = new EVO.EvoSquad([0, 1].flatMap((tm) => forms[tm].map((a, i) => ({ id: ids[tm][i], team: tm as 0 | 1, arch: a, tier: tier as 'pro' }))), { startFull: !!cardHere?.startFull });
        sq.chargeK = cardHere?.chargeK ?? 1;
        const score: [number, number] = [0, 0];
        let off: 0 | 1 = rng() < 0.5 ? 0 : 1, leadChanges = 0, leader = -1, maxDown = [0, 0], poss = 0, evoTime = 0, clock = 0;
        while (score[0] < target && score[1] < target && poss < 200) {
          if (EVO_ON) { sq.setScore(score); evolveReads(sq, off, score, target, rng); }
          const view = EVO_ON ? viewOf(sq, off, ids) : NO_VIEW();
          const o = possession({ tier, lagSec: 0, gap: 1.0, rng, plan: plans[off], evo: view, hero: false });
          const made = (o.end === 'shot' || o.end === 'dunk') && rng() < o.makes;
          const pts = made ? Math.round(o.pts / Math.max(1e-6, o.makes)) : 0;
          score[off] += pts; poss++;
          add(g, 'poss'); add(g, 'pts', pts);
          if (view.off.some((v) => v.power)) { add(g, 'evoPoss'); add(g, 'evoPts', pts); }
          if (view.def.some((v) => v.power)) { add(g, 'evoDefPoss'); add(g, 'evoDefPts', pts); }
          if (!view.off.some((v) => v.power) && !view.def.some((v) => v.power)) { add(g, 'nonePoss'); add(g, 'nonePts', pts); }
          if (EVO_ON) {
            settle(sq, off, ids, o, made, rng);
            const anyOn = sq.slots.some((s) => s.left > 0);
            const dt = o.t + 1.5; if (anyOn) evoTime += dt; clock += dt; sq.tick(dt);
          } else clock += o.t + 1.5;
          const lead = score[0] > score[1] ? 0 : score[1] > score[0] ? 1 : -1;
          if (lead >= 0 && leader >= 0 && lead !== leader) leadChanges++;
          if (lead >= 0) leader = lead;
          maxDown[0] = Math.max(maxDown[0], score[1] - score[0]); maxDown[1] = Math.max(maxDown[1], score[0] - score[1]);
          // make it, take it? No: the 3v3 alternates (the mode's resetPossession hands it over on a make and on a stop)
          off = off === 0 ? 1 : 0;
        }
        const w = score[0] >= target ? 0 : 1;
        margins.push(Math.abs(score[0] - score[1]));
        add(g, 'games'); add(g, 'closeGames', Math.abs(score[0] - score[1]) <= 3 ? 1 : 0); add(g, 'leadChanges', leadChanges);
        add(g, 'comebacks', maxDown[w] >= 6 ? 1 : 0); add(g, 'evoTime', evoTime); add(g, 'clock', clock);
        for (const s of sq.slots) add(g, 'fires', s.fired);
      }
    }
    const sum: Record<string, unknown> = {
      sim: 'game', tier, evo: EVO_ON ? 1 : 0, card: CARD || '-', games: g.games, possPerGame: fmt(g.poss / g.games, 1),
      ptsPerPoss: fmt(g.pts / g.poss), meanMargin: fmt(margins.reduce((a, b) => a + b, 0) / margins.length, 2), closeGamesPct: fmt(100 * g.closeGames / g.games, 1),
      leadChangesPerGame: fmt(g.leadChanges / g.games, 2), comebackPct: fmt(100 * g.comebacks / g.games, 1),
    };
    if (EVO_ON) {
      sum.firesPerPlayerPerGame = fmt(g.fires / 6 / g.games, 2); sum.evoPlayPct = fmt(100 * g.evoTime / g.clock, 1);
      sum.pppOffEvolved = fmt((g.evoPts ?? 0) / Math.max(1, g.evoPoss ?? 0)); sum.pppDefEvolved = fmt((g.evoDefPts ?? 0) / Math.max(1, g.evoDefPoss ?? 0));
      sum.pppNoneOn = fmt((g.nonePts ?? 0) / Math.max(1, g.nonePoss ?? 0));
    }
    OUT[`game-${tier}`] = sum; console.log(JSON.stringify(sum));
  }
}
const jsonOut = arg('--json', '');
if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(OUT, null, 1));
