// lane/lock-swarm: where ten enemies stand round the player over one scripted fight, for plot.mjs:  npx tsx scripts/probes/lock-swarm/track.ts out.json [seed=3] [sec=26] [knob=1 ...]
import { writeFileSync } from 'node:fs';
import { setFeelOverride, setFeelSession, setFeelUser } from '../../../lib/feel-panel/feel';
import { FIGHTS, Rig, SKILLS, fight, layout, type TrackPoint } from './rig';
setFeelUser(true); setFeelSession(null); let seed = 3, sec = 26; const [out, ...rest] = process.argv.slice(2);
for (const a of rest) { const [k, v] = a.split('='); if (k === 'seed') seed = +v; else if (k === 'sec') sec = +v; else if (setFeelOverride(k, +v) === null) throw new Error(`no knob ${k}`); }
console.debug = () => {}; console.info = () => {};
const track: TrackPoint[] = [], rig = new Rig({ foes: layout(FIGHTS['10'], seed), seed, partner: false }); fight(rig, SKILLS[1], seed, { pool: 12, maxSec: sec, track }); rig.dispose(); writeFileSync(out, JSON.stringify(track));
