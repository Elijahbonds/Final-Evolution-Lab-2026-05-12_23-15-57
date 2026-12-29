// MODE BOTS (lane/fight-moves): the pad bot of combat/difficultySim against each duel mode's real rival, `combat.modeStrikesV1` 0 beside 1.
//   N=400 SEED0=5000 [MODES=kvs,mixed] npx tsx scripts/probes/fight-moves/modebots.ts
import { runMatch, type ProfileId, type SimMode, type SimTier } from '@/lib/babylon/combat/difficultySim';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
const E = process.env, N = Number(E.N ?? 400), S0 = Number(E.SEED0 ?? 5000);
setFeelUser(true); setFeelSession(null);
for (const mode of (E.MODES ?? 'kvs,showdown,duel,mixed').split(',') as SimMode[]) for (const profile of (E.PROFILES ?? 'decent,masher').split(',') as ProfileId[]) {
  const row: string[] = [], at: number[][] = [];
  for (const on of [0, 1]) {
    setFeelOverride('combat.modeStrikesV1', on);
    let won = 0, rounds = 0, rw = 0, sec = 0, ring = 0, mine = 0, foe = 0;
    for (let i = 0; i < N; i++) { const m = runMatch({ mode, tier: (E.TIER ?? 'pro') as SimTier, profile, seed: S0 + i }); if (m.won) won++; for (const r of m.rounds) { rounds++; if (r.won) rw++; sec += r.secs; if (r.how === 'ringout') ring++; mine += r.myHp; foe += r.foeHp; } }
    at.push([won / N, rw / rounds, sec / rounds, ring / rounds]);
    row.push(`won ${(100 * won / N).toFixed(1)}% rounds ${(100 * rw / rounds).toFixed(1)}% ${(sec / rounds).toFixed(1)} s ring-outs ${(100 * ring / rounds).toFixed(0)}%`);
  }
  const se = 100 * Math.sqrt(at[0][0] * (1 - at[0][0]) * 2 / N);
  console.log(`${mode} ${profile}: ${row[0]}  ->  ${row[1]}  | wins ${(100 * (at[1][0] - at[0][0])).toFixed(1)} points (±${se.toFixed(1)}), length ${(100 * (at[1][2] / at[0][2] - 1)).toFixed(0)} %`);
}
