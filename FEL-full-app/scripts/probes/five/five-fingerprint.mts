// five-fingerprint — every field of the headless 5-on-5 game for fixed seeds, tiers and switches, as JSON.
//
// The control for any change to lib/babylon/hoops/fullcourt/fiveSim.ts that must not change the game with its new switches at 0:
// print this before and after, and compare the two files byte for byte.
//   npx tsx scripts/probes/five/five-fingerprint.mts > before.json
const { simFiveOnFive } = await import('../../../lib/babylon/hoops/fullcourt/fiveSim.ts');

const out: unknown[] = [];
for (const seed of [7, 11, 13, 17, 23, 101]) for (const tier of ['rookie', 'pro', 'elite'] as const) out.push(simFiveOnFive({ seed, tier }));
out.push(simFiveOnFive({ seed: 7, sim: { ROLE_SPOTS_ON: 0, CARRY_PROTECTED_ON: 0, FOULS_ON: 0 } }));
out.push(simFiveOnFive({ seed: 7, sim: { FIVE_THREE_ON: 0 } }));
out.push(simFiveOnFive({ seed: 11, config: { length: { kind: 'target', target: 21, winBy: 2, cap: 25 } } }));
console.log(JSON.stringify(out, null, 1));
