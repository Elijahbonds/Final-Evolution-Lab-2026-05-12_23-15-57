// lane/ai-defender: HEADLESS — A BEATEN MAN, AND WHAT HE PUTS ON THE SHOT. The real 1v1 defender (DefenderBrain behind its reaction lens,
// on the mode's AiMover 3.6) against the real DribbleController, as hoops-close/drive-sim.mts sets them up; then a MOVE BEATS HIM: he is
// stunned `stunSec` (the spin 0.45 s, the shook 0.7 s) at `beatAtM` from the rim, standing, while the handler goes on to the rim. The
// handler gathers at 2.0 m and releases 0.36 s later (the 1v1 finish's release, the rig's log). Read at the gather and at the release:
// the gap, his recovery path, and the contest the one model gives at the release (hoops/contest contestFrom, the hand up if he is in
// hand-up range facing him: the late read).
// The mode's own wiring is mirrored: `brain.recovery` from the knobs (hoops/aiDefender), the mover's burst while `recoveryKind` is set.
//   npx tsx scripts/probes/ai-defender/chase-sim.mts [--n 300] [--seed 7]     FEEL='{"hoops.aiRecoverOn":0}' = the rival before
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const { setFeelUser, setFeelSession, setFeelOverride } = await import(APP + '/lib/feel-panel/feel.ts');
setFeelUser(true); setFeelSession(null);
if (process.env.FEEL) for (const [k, v] of Object.entries(JSON.parse(process.env.FEEL))) setFeelOverride(k, Number(v));
const { DefenderBrain, DribbleController } = await import(APP + '/lib/babylon/core/BasketballCore.ts');
const { AiMover, AI_SPRINT_X } = await import(APP + '/lib/babylon/core/AiMovement.ts');
const { ReactiveDefender } = await import(APP + '/lib/babylon/hoops/reaction.ts');
const { contestFrom } = await import(APP + '/lib/babylon/hoops/contest.ts');
const { HAND_UP_RANGE, HAND_UP_FACING_COS } = await import(APP + '/lib/babylon/core/HoopsDefense.ts');
const AD = await import(APP + '/lib/babylon/hoops/aiDefender.ts');
const { ONEVONE_TIER } = await import(APP + '/lib/babylon/modes/onevoneRules.ts').catch(() => ({ ONEVONE_TIER: null }));
const { Vector3 } = await import('@babylonjs/core');

const arg = (k: string, d: string) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : d; };
const RUN = Number(arg('--run', '3.6'));   // the defender's run top: 3.6 = the 1v1 rival, 3.8 = a 3v3 defender (FOE_RUN_MPS)
const N = Number(arg('--n', '300')); const SEED = Number(arg('--seed', '7'));
const mkRng = (seed: number) => { let s = seed >>> 0; return () => { s += 0x6D2B79F5; let r = Math.imul(s ^ (s >>> 15), 1 | s); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; };
const DT = 1 / 60; const RIM = new Vector3(0, 0, -0.6);
const med = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor((s.length - 1) / 2)] : NaN; };
const AGGR: Record<string, number> = { rookie: 0.45, pro: 0.6, elite: 0.75 };
const RELEASE_AFTER_GATHER = 0.36, GATHER_M = 2.0;

type Case = { name: string; sprint: boolean; stunSec: number; beatAtM: number };
const CASES: Case[] = [
  { name: 'spin beat 5 m out, jog', sprint: false, stunSec: 0.45, beatAtM: 5 },
  { name: 'spin beat 5 m out, turbo', sprint: true, stunSec: 0.45, beatAtM: 5 },
  { name: 'shook 6 m out, turbo', sprint: true, stunSec: 0.7, beatAtM: 6 },
  { name: 'no beat, turbo straight', sprint: true, stunSec: 0, beatAtM: 99 },
];
for (const tier of ['rookie', 'pro', 'elite'] as const) {
  for (const c of CASES) {
    const rng = mkRng(SEED * 31 + tier.length * 7 + Math.round(c.stunSec * 100) + c.beatAtM);
    const gapsG: number[] = [], gapsR: number[] = [], cons: number[] = []; let open = 0, inReach = 0, cut = 0, trail = 0, n = 0;
    for (let k = 0; k < N; k++) {
      const a = (rng() - 0.5) * 1.2, r = 7 + rng() * 1.5;
      const hero = new Vector3(Math.sin(a) * r, 0, RIM.z + Math.cos(a) * r);
      const toRim = RIM.subtract(hero); toRim.y = 0; toRim.normalize();
      const def = hero.add(toRim.scale(1.25));
      const ctl = new DribbleController(); ctl.setFacing(Math.atan2(toRim.x, toRim.z));
      const aggr = (ONEVONE_TIER as Record<string, { defenderAggression?: number }> | null)?.[tier]?.defenderAggression ?? AGGR[tier];
      const brain = new DefenderBrain(aggr, null, rng); const lens = new ReactiveDefender(brain); lens.setTier(tier);
      const mover = new AiMover(RUN);
      let stun = 0, beatDone = false, gatherT = -1, sawCut = false, sawTrail = false;
      const side = rng() < 0.5 ? -1 : 1;
      for (let t = 0; t < 7; t += DT) {
        const tr = RIM.subtract(hero); tr.y = 0; const L = tr.length(); tr.normalize();
        if (!beatDone && L <= c.beatAtM) {
          beatDone = true; stun = c.stunSec;
          // the move's burst carries him a step past the defender's side (the beat): the handler cuts 0.9 m sideways of the man
          hero.x += -tr.z * side * 0.9; hero.z += tr.x * side * 0.9;
        }
        if (gatherT < 0) { ctl.update(DT, tr.x, -tr.z, c.sprint); hero.addInPlace(ctl.vel.scale(DT)); }
        else { const s = Math.max(0, 1 - (t - gatherT) / 0.3); hero.addInPlace(ctl.vel.scale(DT * s)); }   // the gather's hop carries a little
        // the mode's wiring (OneVOneMode): the recovery config, the burst while he recovers, a stunned man stands
        const rec = { recover: AD.aiRecoverOn(tier), leadSec: AD.aiRecoverLeadSec(), sprintMps: RUN * AI_SPRINT_X * AD.aiRecoverBurstX(), cutoffLeadSec: AD.aiCutoffLeadSec() };
        brain.recovery = rec.recover || rec.cutoffLeadSec > 0 ? rec : null;
        const it = lens.decide(DT, def, hero, RIM, [def], [hero]);
        mover.speedScale = brain.recoveryKind ? AD.aiRecoverBurstX() : 1;
        if (brain.recoveryKind === 'cutoff') sawCut = true; if (brain.recoveryKind === 'trail') sawTrail = true;
        if (stun > 0) { stun -= DT; mover.stop(); } else { const st = mover.stepIntent(DT, it); def.addInPlace(st.vel.scale(DT)); }
        const bx = hero.x - def.x, bz = hero.z - def.z, bd = Math.hypot(bx, bz);
        if (bd < 1.0 && bd > 1e-4) { const p = (1.0 - bd) / 2; hero.x += bx / bd * p; hero.z += bz / bd * p; def.x -= bx / bd * p; def.z -= bz / bd * p; }
        if (gatherT < 0 && L <= GATHER_M) { gatherT = t; gapsG.push(Math.hypot(def.x - hero.x, def.z - hero.z)); }
        if (gatherT >= 0 && t - gatherT >= RELEASE_AFTER_GATHER) {
          const d = Math.hypot(def.x - hero.x, def.z - hero.z);
          const out = stun > 0;
          const hand = !out && d <= HAND_UP_RANGE;   // facing: his chest is on the handler inside range (facePlay); the late read's hand
          const con = out ? 0 : contestFrom({ dist: d, facingCos: hand ? Math.max(HAND_UP_FACING_COS, 1) : 0, handUp: hand, jumpAge: Infinity, closeMps: 0 }).contest;
          gapsR.push(d); cons.push(con); if (con <= 0.001) open++; if (d <= HAND_UP_RANGE) inReach++; n++;
          if (sawCut) cut++; if (sawTrail) trail++;
          break;
        }
      }
    }
    console.log(`${tier.padEnd(6)} ${c.name.padEnd(26)} gap at gather ${med(gapsG).toFixed(2)} m, at release ${med(gapsR).toFixed(2)} m · contest med ${med(cons).toFixed(2)} · open ${(100 * open / Math.max(1, n)).toFixed(0)}% · in reach ${(100 * inReach / Math.max(1, n)).toFixed(0)}% · cutoff ${cut} trail ${trail} (${n}/${N})`);
  }
}
