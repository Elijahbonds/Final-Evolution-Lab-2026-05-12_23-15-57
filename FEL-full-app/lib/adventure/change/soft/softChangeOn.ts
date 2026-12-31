/**
 * SOFT MARKS IN LANTERNSIDE AND VENICE, put together (lane/world-change, knob world.changeSoft). Magic is only cast there while
 * `world.showMoves` lets your moves play for show (0 as shipped), so this needs both, and is mounted beside them (host/showMoves.ts).
 *
 * DRAWS. A phone's rows are full in both places (city 76 of 76, Venice 67 of 67). The marks have no draw of their own (marksPen.ts), but a
 * mark that lies there keeps one of the magic effects' two draws awake after the spell is over. So 1 = computers and TV, 2 = phones too, and 2
 * waits for a phone row that has room. Nothing is saved and nothing is solid: the ground you stand on never moves.
 */
import type { Scene } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
import { oneWorldOn } from '@/lib/adventure/world/oneWorld';   // lane/world-integrate
import type { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
import type { WorldSource } from '@/lib/babylon/adventure/host/hostWorld';
import { showMovesOn } from '@/lib/babylon/adventure/host/showMovesOn';
import { isHostile } from '@/lib/babylon/adventure/combat/lock';
import { drawChange } from '@/lib/babylon/visual/magicFx/worldMarks';
import { magicOneOn } from '@/lib/babylon/visual/magicFx/switches';
import { ChangeCaster } from '../cast';
import { OVER_M, mountMarks } from '../marksPen';
import { react } from '../react';
import { worldChangeReactOn } from '../reactOn';
import type { Op, Source } from '../table';
import { mountShared } from '../shared/sharedOn';
import { ChangeField } from '../state';
import { softPlace } from './softPlace';

/** world.changeSoft: 0 = spells leave nothing there; 1 = soft marks on computers and TV; 2 = phones too. Ships 0. */
export const WORLD_CHANGE_SOFT = 2;
export const worldChangeSoftOn = (phone: boolean): boolean => (feel('world.changeSoft', WORLD_CHANGE_SOFT) >= (phone ? 1.5 : 0.5) || (!phone && oneWorldOn())) && showMovesOn() && magicOneOn();
/** At a target this near and this far off the line ahead the spell flies level, as before (m, radians). */
const AIM = { m: 20, rad: 0.45 } as const;

export interface SoftChange { field: ChangeField; dispose(): void }

export function mountSoftChange(scene: Scene, host: AdventureHost, source: WorldSource, where: 'city' | 'venice'): SoftChange | null {
  if (!worldChangeSoftOn((scene.metadata as { felTier?: string } | null | undefined)?.felTier === 'mobile')) return null;
  const field = new ChangeField(), place = softPlace(source, { indoors: () => source.indoors?.() ?? false });
  const caster = new ChangeCaster({
    field, place, bolts: host.magic.bolts, bus: host.bus, mine: (id) => id === host.playerId, actorOf: (id) => host.world.actors.get(id), shapeOf: (id) => host.magic.spells.get(id)?.shape,
    atFoe: (a) => host.world.near(a.pos, AIM.m).some((f) => { const d = Math.atan2(f.pos.x - a.pos.x, f.pos.z - a.pos.z) - a.facingYaw; return isHostile(a, f) && Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) < AIM.rad; }),
    ...(worldChangeReactOn() ? { react: (src: Source, x: number, z: number, ops: readonly Op[]) => react(field, src, x, z, ops) } : {}),
    onEvent: (e) => { if (e.stamp) drawChange(scene, e); },
  });
  const shared = mountShared(field, where, true);   // world.changeShared (0 = null)
  const off = host.onTick(() => { if (field.list.length && place.cls === 'still') field.remove(() => true); field.step(host.tSec); caster.step(host.player); shared?.step(); });
  const marks = mountMarks(scene, field, () => host.player.pos, OVER_M.street);
  const api: SoftChange = { field, dispose() { off(); shared?.dispose(); caster.dispose(); marks.dispose(); } };
  (scene.metadata ??= {}).felSoftChange = api;   // the probe seam
  return api;
}
