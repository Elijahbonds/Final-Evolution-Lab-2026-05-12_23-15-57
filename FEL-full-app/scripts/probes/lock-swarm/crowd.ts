// lane/lock-swarm: the same scripted crowd for cost.ts and alloc.ts: n enemies that never fall round a player who walks a loop and locks now and then.
import { setFeelOverride, setFeelSession, setFeelUser } from '../../../lib/feel-panel/feel';
import { AdventureHost } from '../../../lib/babylon/adventure/host/AdventureHost';
import { emptyAdventureSave } from '../../../lib/babylon/adventure/contracts';
import { flat, groundYOf, clearBetween } from '../../../lib/babylon/adventure/world/pieces';
import { MONSTERS } from '../../../lib/babylon/adventure/combat/monsters/defs';
export function makeCrowd(argv: string[]) {
  const arg = new Map(argv.map((a) => a.split('=') as [string, string]));
  setFeelUser(true); setFeelSession(null); for (const [k, v] of arg) if (k.includes('.')) setFeelOverride(k, Number(v));
  const n = Number(arg.get('n') ?? 20), kinds = ['brute', 'skitter', 'caster', 'flyer', 'swarm'] as const, g = [flat('g', -90, 90, -90, 90, 0)];
  const h = new AdventureHost({ world: { groundY: (x, z) => groundYOf(g, x, z), clear: (a, b) => clearBetween(g, a, b), rails: { id: 'none', segments: [] }, walls: [], bounds: { minX: -90, maxX: 90, minZ: -90, maxZ: 90 } }, save: emptyAdventureSave(0), playerSpawn: { pos: { x: 0, y: 0, z: 0 }, yaw: 0 }, seed: 3 });
  for (let i = 0; i < n; i++) { const d = MONSTERS[kinds[i % 5]]; h.spawnMonster(d, `m${i}`, { x: Math.sin(i) * (6 + i % 7), y: d.hoverM, z: Math.cos(i) * (6 + i % 7) }, { fly: d.hoverM > 0 }); }
  let f = 0; h.setInputSource(h.playerId, (i) => { i.move.x = Math.sin(f * 0.01); i.move.y = Math.cos(f * 0.013); i.lock = f % 200 === 5; });
  const step = (): void => { h.frame(1 / 60); f++; for (const a of h.world.actors.values()) a.stats.hp.cur = a.stats.hp.max; };
  return { h, arg, step, n, knobs: [...arg].filter(([k]) => k.includes('.')).map(([k]) => k).join(' ') || 'none' };
}
