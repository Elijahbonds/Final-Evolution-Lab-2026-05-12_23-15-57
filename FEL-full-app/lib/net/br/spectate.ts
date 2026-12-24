// lane/br-online: whose fight you watch once you are out (or when you only came to watch). Pure.
import type { BRMatch } from '../../babylon/adventure/br/match';
import type { ActorId } from '../../babylon/adventure/contracts';

/** Who can be watched, in the order NEXT goes: your teammate, then the real people, then the bots, each in seat order. */
export function watchable(m: BRMatch, me: ActorId | null, here: (id: ActorId) => boolean): ActorId[] {
  const team = me ? m.fighter(me)?.team ?? -1 : -1;
  const rank = (id: ActorId, t: number): number => (t === team ? 0 : here(id) ? 1 : 2);
  return m.fighters.filter((f) => f.id !== me && f.status !== 'out' && m.world.actors.has(f.id))
    .map((f) => ({ id: f.id, k: rank(f.id, f.team) * 100 + f.seat })).sort((a, b) => a.k - b.k).map((x) => x.id);
}

/** The one being watched now: the same while they are in; the next in line when they go out or when `step` asks (null: nobody is left). */
export function nextWatched(list: readonly ActorId[], now: ActorId | null, step = 0): ActorId | null {
  if (!list.length) return null;
  const i = now ? list.indexOf(now) : -1;
  if (i < 0) return list[0];
  return list[(i + step + list.length) % list.length];
}
