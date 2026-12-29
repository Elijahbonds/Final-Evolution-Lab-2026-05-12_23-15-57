import { appendFileSync } from 'node:fs';
// FIGHT-MOVES bot fights (lane/fight-moves, 2026-12-28): the same scripted player against the yard's camp, many seeds, no picture: how long a
// fight takes, what it costs, what it deals. Runs on the code before the lane too (copy this file into that checkout), for a true before and after.
//   [FOES=all] [SPREAD=1] [SEED0=0] [JSONL=file: one line a fight, to add runs up] npx tsx scripts/probes/fight-moves/bots.ts [seeds=40] [name={"knob":1}] ...
import { resetAllFeelOverrides, setFeelOverride, setFeelSession, setFeelUser } from '../../../lib/feel-panel/feel';
import { fightStateOf } from '../../../lib/babylon/adventure/combat/fightState';
import { seededRng } from '../../../lib/babylon/adventure/combat/index';
import { createSandbox } from '../../../lib/babylon/adventure/world/sandboxSetup';

const LIMIT = 75 * 60;   // frames
function fight(seed: number, stickPlay: boolean) {
  const { host } = createSandbox({ seed, start: 'camp' }), p = host.player, rng = seededRng(seed * 31 + 7);
  if (process.env.SPREAD) for (const a of host.world.actors.values()) if (a.kind === 'monster') { a.pos.x += (rng() - 0.5) * 9; a.pos.z += (rng() - 0.5) * 9; }   // SPREAD=1: the camp stands otherwise in every fight
  if (host.partnerActor) host.despawn(host.partnerActor.id);   // the player's own hands only
  const keep = (process.env.FOES ?? 'brute.1,skitter.1,caster.1').split(',');   // a fight about even; FOES=all is the whole camp, which beats it
  if (keep[0] !== 'all') for (const a of [...host.world.actors.values()]) if (a.kind === 'monster' && !keep.includes(a.id)) host.despawn(a.id);
  let f = 0, dealt = 0, taken = 0, hits = 0, dodged = 0, swings = 0, was: unknown = null, wasT = 0, nextPress = 0, k = 0, answered = '', dead = false, rolls = 0, wasRoll = 0;
  host.bus.on('damage', (e) => { if (e.sourceId === p.id && e.outcome === 'hit') { dealt += e.amount; hits++; } if (e.targetId === p.id) { taken += e.amount; if (e.outcome === 'dodged') dodged++; } });
  const foes = () => [...host.world.actors.values()].filter((a) => a.kind === 'monster' && a.stats.hp.cur > 0);
  let dashUntil = 0, guardUntil = 0, sx = 0, sz = 0;
  host.setInputSource(p.id, (o) => {
    o.camYaw = 0; o.attackLight = o.attackHeavy = o.dash = o.dashHeld = o.guardHeld = o.lock = false;
    const all = foes(); if (!all.length) return;
    const lk = p.lock?.hard ? all.find((a) => a.id === p.lock!.actorId) : undefined;
    const m = lk ?? all.sort((a, b) => Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) - Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z))[0];
    if (!lk && f % 15 === 0) o.lock = true;
    const dx = m.pos.x - p.pos.x, dz = m.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
    if (f < guardUntil) { o.guardHeld = true; o.move.x = o.move.y = 0; return; }
    // a person sees a wind-up late in it and answers seven in ten: a roll to the side, or the guard
    for (const a of all) { const t = host.combat.telegraphOf(a.id); if (t?.phase === 'windup' && t.t01 > 0.7 && answered !== `${a.id}` && Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) < t.range + 1.2) { answered = a.id; const r = rng(); if (r < 0.45) { o.dash = true; sx = uz; sz = -ux; o.move.x = sx; o.move.y = sz; dashUntil = f + 5; return; } if (r < 0.7) { guardUntil = f + 24; return; } } else if (!t && answered === a.id) answered = ''; }
    if (f >= dashUntil) { o.move.x = d > 1.7 ? ux : 0; o.move.y = d > 1.7 ? uz : 0; } else { o.move.x = sx; o.move.y = sz; }
    if (d < 2.7 && f >= nextPress && p.stats.stamina.cur > 12) {   // keeps pressing, rolls or not, as people do
      nextPress = f + 9 + Math.floor(rng() * 6); if (k++ % 4 === 3) o.attackHeavy = true; else o.attackLight = true;
      if (stickPlay) { const w = Math.floor(rng() * 4), [x, z] = [[0, 0], [uz, -ux], [-ux, -uz], [ux, uz]][w]; o.move.x = x; o.move.y = z; }
    }
  });
  for (; f < LIMIT; f++) {
    host.tick(); const fs = fightStateOf(p);
    if (fs.move && (fs.move !== was || fs.moveT < wasT)) swings++; was = fs.move; wasT = fs.moveT;
    if (fs.rollSec > wasRoll) rolls++; wasRoll = fs.rollSec;
    if (p.stats.hp.cur <= 0) { dead = true; break; }
    if (!foes().length) break;
  }
  const sec = f / 60; return { sec, won: !dead && f < LIMIT, dead, dealt, taken, hits, swings, dodged, rolls };
}
const args = process.argv.slice(2), n = Number(args[0] ?? 40);
for (const spec of args.slice(1).length ? args.slice(1) : ['shipped={}']) {
  const i = spec.indexOf('='), name = spec.slice(0, i); setFeelUser(true); setFeelSession(null); resetAllFeelOverrides();
  for (const [k, v] of Object.entries(JSON.parse(spec.slice(i + 1)))) if (setFeelOverride(k, Number(v)) === null) console.log('no such knob', k);
  const r = Array.from({ length: n }, (_, s) => fight(s + 1 + Number(process.env.SEED0 ?? 0), name.includes('stick'))), avg = (g: (x: ReturnType<typeof fight>) => number) => r.reduce((a, x) => a + g(x), 0) / n;
  if (process.env.JSONL) appendFileSync(process.env.JSONL, r.map((x) => JSON.stringify({ name, ...x })).join('\n') + '\n');
  const se = (g: (x: ReturnType<typeof fight>) => number) => { const m = avg(g); return Math.sqrt(r.reduce((a, x) => a + (g(x) - m) ** 2, 0) / n / n); }, two = (g: (x: ReturnType<typeof fight>) => number, d = 2) => `${avg(g).toFixed(d)} ±${se(g).toFixed(d)}`;
  console.log(`${name.padEnd(14)} won ${r.filter((x) => x.won).length}/${n} lost ${r.filter((x) => x.dead).length}  sec ${two((x) => x.sec, 1)}  dealt/s ${two((x) => x.dealt / x.sec)}  taken/s ${two((x) => x.taken / x.sec)}  hits/swing ${avg((x) => x.hits / Math.max(1, x.swings)).toFixed(2)}  swings ${avg((x) => x.swings).toFixed(0)}  rolls ${avg((x) => x.rolls).toFixed(1)} dodged ${avg((x) => x.dodged).toFixed(1)}`);
}
process.exit(0);
