// The open-fire table (lane/open-fire): the scripted player (adventure/host/fireAll) over every move, place, device and state, headless.
//   npx tsx scripts/probes/open-fire/table.ts [--places=yard,royale] [--devices=pad] [--states=standing] [--moves=text] [--rows] [--sim] [--show]
//   --show: Venice, the city and the coast with world.showMoves at 1
import { walkOnly } from '../../../lib/babylon/modes/VeniceHubMode';
import { zoneMoveOnly } from '../../../lib/babylon/modes/CoastZoneMode';
import type { MoveInput } from '../../../lib/babylon/adventure/contracts';
import { DEVICES, headlessScene, PLACES } from '../../../lib/babylon/adventure/host/fireKit';
import { showMovesFilter } from '../../../lib/babylon/adventure/host/showMoves';
import { FIRE_MOVES, fire, STATES, type Answer } from '../../../lib/babylon/adventure/host/fireAll';

const arg = (n: string) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split('=')[1]?.split(',') ?? null;
const places = PLACES.filter((p) => !arg('places') || arg('places')!.includes(p));
const devices = DEVICES.filter((p) => !arg('devices') || arg('devices')!.includes(p));
const states = STATES.filter((p) => !arg('states') || arg('states')!.includes(p));
const moves = FIRE_MOVES.filter((m) => !arg('moves') || arg('moves')!.some((x) => m.id.includes(x)));
const sim = process.argv.includes('--sim');
const show = process.argv.includes('--show');
const walk = { venice: (i: MoveInput) => (show ? showMovesFilter(i, walkOnly, true, false) : walkOnly(i)), coast: (i: MoveInput) => (show ? showMovesFilter(i, zoneMoveOnly, true, false) : zoneMoveOnly(i)) };
console.info = () => {};
let scene = headlessScene(), n = 0;
const next = () => { if (sim) return null; if (n++ % 200 === 0) { scene.dispose(); scene = headlessScene(); } return scene; };
const rows: Answer[] = [];
const t0 = Date.now();
for (const p of places) for (const m of moves) for (const s of states) { if (m.states && !m.states.includes(s)) continue; for (const d of devices) rows.push(fire(m, p, d, s, { scene: next, walk })); }
const count = (f: (a: Answer) => boolean) => rows.filter(f).length;
const kinds = ['nothing', 'shut, silent', 'no button', 'no body', 'no effect', 'no sound', 'fires', 'shut, says why', 'not here'] as const;
console.log(`cases ${rows.length} in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
for (const k of kinds) console.log(k.padEnd(16), String(count((a) => a.verdicts.includes(k))).padStart(6), places.map((p) => `${p} ${count((a) => a.place === p && a.verdicts.includes(k))}`).join(' · '));
console.log('\nmove'.padEnd(46), kinds.map((k) => k.slice(0, 9).padStart(10)).join(''));
for (const m of moves) console.log(m.id.padEnd(45), kinds.map((k) => String(count((a) => a.move === m.id && a.verdicts.includes(k)) || '.').padStart(10)).join(''));
if (process.argv.includes('--rows')) for (const a of rows) if (!a.verdicts.includes('fires')) console.log(`${a.move} | ${a.place} | ${a.device} | ${a.state} | ${a.verdicts.join(', ')}${a.why ? ` (${a.why})` : ''}`);
process.exit(0);
