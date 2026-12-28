/**
 * YOUR MOVES IN THE CITY AND ON THE COAST (lane/open-fire). A PROPOSAL, OFF: today Venice, Lanternside and the coast throw every fight
 * press away on purpose (VeniceHubMode walkOnly: "Venice has no fights"; CoastZoneMode zoneMoveOnly). `world.showMoves` 0 keeps that rule
 * exactly: nothing here is built and no press gets through.
 *
 * At 1 the strikes, the guard and your spells PLAY there, for show: the body, the effect and the sound, and nothing else. Nobody in these
 * places is a fighter (the walkers and the townsfolk are not actors in the host), so a strike has nobody to hit: no harm, no fright, no
 * reward. Lock-on, slow-time, the partner's orders and fusing stay out, and at a spot's card the buttons belong to the card.
 */
import type { Scene } from '@babylonjs/core';
import type { MoveInput } from '../contracts';
import { bindCombatView } from '../combat/view';
import { bindMagicView } from '../magic/view';
import { mountStorySfx, storyPlay } from '../audio/playStory';
import type { SpellLoadout } from '../magic/cast';
import { loadAdventureSave } from '../save';
import type { AdventureHost } from './AdventureHost';
import { showMovesOn } from './showMovesOn';

/** The place's own filter, then the show moves let back through. `atSpot`: a walk-up card has the buttons. */
export function showMovesFilter(out: MoveInput, placeFilter: (i: MoveInput) => MoveInput, on: boolean, atSpot: boolean): MoveInput {
  const { attackLight, attackHeavy, attackHeavyHeld, guardHeld, magic, magicHeld, magicSlot } = out;
  placeFilter(out);
  out.attackHeavyHeld = false;
  if (on && !atSpot) Object.assign(out, { attackLight, attackHeavy, attackHeavyHeld, guardHeld, magic, magicHeld, magicSlot });
  return out;
}

/** The spells your story save knows (read, never written), for a place that lends the host an empty save. */
export function storySpells(): SpellLoadout {
  try { return loadAdventureSave({ now: Date.now() }).save.player.spells; } catch { return { known: [], equipped: [] }; }
}

export interface ShowMoves { sync(dt: number, camYaw: number): void; dispose(): void }

/** The views and the sound of the moves in a place that has none, or null with the knob at 0. */
export function mountShowMoves(scene: Scene, host: AdventureHost, juice: { hitStop(ms?: number): void; shake(amp?: number, ms?: number): void }): ShowMoves | null {
  if (!showMovesOn()) return null;
  const at = { scene, bus: host.bus, actors: host.world.actors, localPlayerId: host.playerId };
  const combat = bindCombatView({ ...at, combat: host.combat, juice: { hitStop: () => {}, shake: () => {} } });
  const magic = bindMagicView({ ...at, magic: host.magic, juice: juice as never });
  // the place has its own steps, jumps and landings
  const sfx = mountStorySfx({ bus: host.bus, combat: host.combat, playerId: host.playerId, partnerId: () => null, actor: (id) => host.world.actors.get(id), ambient: false },
    (name, o) => { if (!/\.(step|jump|land|wallrun|mount|sprint)/.test(o.tag)) storyPlay(name, o); });
  return {
    sync(dt, camYaw) { combat.sync(); magic.sync(); sfx?.update(dt, camYaw); },
    dispose() { combat.dispose(); magic.dispose(); sfx?.dispose(); },
  };
}
