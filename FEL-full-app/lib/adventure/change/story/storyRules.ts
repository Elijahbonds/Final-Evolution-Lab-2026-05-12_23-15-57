/**
 * THE STORY'S CHANGED GROUND, THE RULES (lane/world-change; world.changeStory): the field, the caster and the foes on one host, with nothing
 * drawn. The mode mounts it through storyChangeOn.ts; the tests run it on the real host.
 *
 * The spells are the player's own: nothing is lent and nothing is saved. HEAVY stays the heavy strike it is in a fight: no slam here.
 */
import type { AdventureActor } from '@/lib/babylon/adventure/contracts';
import { isHostile } from '@/lib/babylon/adventure/combat/lock';
import type { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
import { setStoryGroundChange, type StoryMap } from '@/lib/babylon/adventure/world/story/storyMap';
import { hiddenIn, react } from '../react';
import type { Op, Source } from '../table';
import { ChangeCaster, type ChangeEvent } from '../cast';
import { BODY_PAD_M, ChangeField, type Stamp } from '../state';
import { walledBy } from '../wayRound';
import { StoneFoes } from './foes';
import { storyKeepOuts, storyPlace } from './storyPlace';

/** A foe this near and this far off your line ahead means the cast is at it (m, radians). [TUNE] */
export const AT_FOE = { m: 20, rad: 0.45 } as const;

export interface StoryRules { field: ChangeField; foes: StoneFoes; dispose(): void }

export function mountStoryRules(host: AdventureHost, map: StoryMap, o: { chapterRunning: () => boolean; onEvent?: (e: ChangeEvent) => void; onCrack?: (s: Stamp) => void; by?: string; react?: boolean }): StoryRules {
  const reacts = o.react ?? false;
  const field = new ChangeField(storyKeepOuts(map), o.by), active = (): boolean => !o.chapterRunning(), place = storyPlace(map, field, { active });
  const foes = new StoneFoes(host, field, place.terrainY, o.onCrack);
  setStoryGroundChange(map, { over: (x, z, y) => field.over(x, z, y, BODY_PAD_M), clear: (a, b) => field.clear(a, b), walled: (a, b) => walledBy(field, a, b) || (reacts && dark(a, b)), roundStone: (self, move, target) => foes.partner(self, move, target) });
  // the dark hides the party: a foe farther off neither strikes, throws nor comes (it asks `walled` from itself to you)
  const dark = (from: { x: number; z: number }, to: { x: number; z: number }): boolean => [host.player, host.partnerActor].some((q) => !!q && q.pos === to && hiddenIn(field, to, from));
  const atFoe = (a: AdventureActor): boolean => {
    for (const f of host.world.near(a.pos, AT_FOE.m)) {
      if (!isHostile(a, f)) continue;
      const off = Math.atan2(f.pos.x - a.pos.x, f.pos.z - a.pos.z) - a.facingYaw;
      if (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < AT_FOE.rad) return true;
    }
    return false;
  };
  const caster = new ChangeCaster({
    field, place, atFoe, ...(reacts ? { react: (src: Source, x: number, z: number, ops: readonly Op[]) => react(field, src, x, z, ops) } : {}), bolts: host.magic.bolts, bus: host.bus, onEvent: o.onEvent,
    // where the ground may not change, a spell is only a spell
    mine: (id) => { const a = host.world.actors.get(id); return (id === host.playerId || id === host.partnerId) && !!a && active() && place.open(a.pos.x, a.pos.z); },
    actorOf: (id) => host.world.actors.get(id), shapeOf: (id) => host.magic.spells.get(id)?.shape,
  });
  let last = host.tSec;
  const off = host.onTick(() => {
    const dt = Math.max(0, host.tSec - last); last = host.tSec;
    if (!active() && field.list.length) field.remove(() => true);   // a chapter begins on clean ground
    field.step(host.tSec); caster.step(host.player); foes.step(dt); if (reacts) foes.lose((a) => dark(a.pos, (a.lock ? host.world.actors.get(a.lock.actorId) ?? host.player : host.player).pos));
  });
  return { field, foes, dispose() { off(); caster.dispose(); setStoryGroundChange(map, null); } };
}
