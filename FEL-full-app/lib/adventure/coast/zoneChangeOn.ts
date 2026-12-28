/**
 * MAGIC THAT CHANGES THE COAST, put together (lane/world-change, knob world.change). CoastZoneMode mounts it with the knob on and calls it
 * at four points; at 0 nothing here is built and no press gets through, exactly as before.
 *
 * THE SPELLS. Only two are ever taught in the story so far, so the Coast LENDS you four while you are there, one on each side of the
 * d-pad: ice up, earth right, fire down, light left. Nothing is written to the save. `assumption:` the four are the coordinator's to change.
 */
import { Vector3, type Scene } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
import type { MoveInput } from '@/lib/babylon/adventure/contracts';
import type { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
import { bindMagicView } from '@/lib/babylon/adventure/magic/view';
import type { SpellLoadout } from '@/lib/babylon/adventure/magic/cast';
import { ELEMENT_TINT } from '@/lib/babylon/adventure/combat/view';
import { EffectsKit } from '@/lib/babylon/visual/EffectsKit';
import { ChangeCaster, type ChangeEvent } from '@/lib/adventure/change/cast';
import { changeUi } from '@/lib/adventure/change/ui';
import { ChangeField } from '@/lib/adventure/change/state';
import { QUAD_M } from '@/lib/adventure/change/patch';
import { mountChangeView, type ChangeView } from '@/lib/adventure/change/view';
import { coastKeepOuts, coastPlace } from './zoneChange';
import { FINE_DIV, drawnY, type ZoneGround } from './zoneView';
import { PIECE_M, dropGroundChange, inZoneAt, pieceAt, pieceKey, pieceRect, setGroundChange, terrainY, type PropPlace } from './zoneLayout';

/** world.change: 1 = magic and slams change the Coast's ground; 0 = the Coast as before. Ships 0 until the owner has seen a film. */
export const WORLD_CHANGE = 0;
export const worldChangeOn = (): boolean => feel('world.change', WORLD_CHANGE) >= 0.5;

/** Up, right, down, left on the d-pad. */
export const LENT_SPELLS = ['bolt.ice', 'bolt.earth', 'bolt.fire', 'bolt.light'] as const;
export const lentLoadout = (): SpellLoadout => ({ known: [...LENT_SPELLS], equipped: [...LENT_SPELLS] });

export interface CoastChange {
  field: ChangeField;
  /** Before the place's own filter (zoneMoveOnly) throws the fight presses away: remember them; after it: let magic and the slam back in. */
  keep(inp: MoveInput): void;
  give(inp: MoveInput): void;
  frame(dt: number): void;
  view: ChangeView;
  events: ChangeEvent[];
  dispose(): void;
}

export interface CoastChangeOptions {
  field: ChangeField;
  ground: ZoneGround;
  juice: { shake(amp?: number, ms?: number): void } | null;
  animals?: () => readonly { x: number; z: number }[];
  extraProps?: readonly PropPlace[];
}

/** The field must exist before the host asks for the ground: mounted first, handed in here. */
export function coastField(glass: boolean): ChangeField { const f = new ChangeField(coastKeepOuts(glass)); setGroundChange(f); return f; }

export function mountCoastChange(scene: Scene, host: AdventureHost, o: CoastChangeOptions): CoastChange {
  const { field } = o, place = coastPlace({ extra: o.extraProps, animals: o.animals });
  const mine = (id: string): boolean => id === host.playerId || id === host.partnerId;
  const events: ChangeEvent[] = [], at = new Vector3();
  const burst = (e: { x: number; y: number; z: number }, kind: 'dust' | 'sparks', k: number, tint?: string): void => { at.set(e.x, e.y + 0.15, e.z); EffectsKit.burst(scene, at, kind, k, tint); };
  const caster = new ChangeCaster({
    field, place, mine, actorOf: (id) => host.world.actors.get(id), bolts: host.magic.bolts, bus: host.bus, shapeOf: (id) => host.magic.spells.get(id)?.shape,
    onEvent: (e) => {
      events.push(e); if (events.length > 40) events.shift();
      if (e.kind === 'refused') { changeUi.note(); return; }
      if (e.kind === 'slam') { burst(e, 'dust', 2, '#d9c39a'); o.juice?.shake(0.16, 200); }
      else if (e.kind === 'raise') { burst(e, 'dust', 1.8, '#cbb189'); o.juice?.shake(0.07, 220); }
      else if (e.src !== 'slam') burst(e, 'sparks', e.kind === 'path' ? 1.4 : 1.2, ELEMENT_TINT[e.src]);
      if (e.ops.includes('crater') && e.kind === 'land') { burst(e, 'dust', 1.6, '#cbb189'); o.juice?.shake(0.08, 160); }
    },
  });
  const offTick = host.onTick(() => { field.step(host.tSec, bodies()); caster.step(host.player); });
  function* bodies(): Iterable<{ x: number; z: number }> { for (const a of host.world.actors.values()) yield a.pos; }

  // which 2 m squares are out of the drawn land, by piece
  let cutPieces = new Set<string>(), upKey = '', upRev = 0;
  const pieceOfQuad = (i: number, j: number): [number, number] => pieceAt(i * QUAD_M + 1, j * QUAD_M + 1);
  const view = mountChangeView(scene, field, {
    material: o.ground.material, uvM: PIECE_M, color: o.ground.color, trueY: terrainY,
    cornerY: (x, z) => { const [a, b] = pieceAt(x, z); return drawnY(x, z, pieceRect(a, b)); },
    open: (i, j) => inZoneAt(i * QUAD_M + 1, j * QUAD_M + 1) && o.ground.fineOn(pieceKey(...pieceOfQuad(i, j))),
    rev() {
      // the pieces whose 2 m mesh is up under a change: when that moves, the patch is laid again
      const key = field.list.map((s) => (o.ground.fineOn(pieceKey(...pieceAt(s.x, s.z))) ? '1' : '0')).join('');
      if (key !== upKey) { upKey = key; upRev++; }
      return upRev;
    },
    cut(quads) {
      const by = new Map<string, Set<number>>();
      for (const [i, j] of quads) {
        const [a, b] = pieceOfQuad(i, j), r = pieceRect(a, b), k = pieceKey(a, b), s = by.get(k) ?? new Set<number>();
        s.add((FINE_DIV - 1 - (j - r.minZ / QUAD_M)) * FINE_DIV + (i - r.minX / QUAD_M)); by.set(k, s);
      }
      for (const k of cutPieces) if (!by.has(k)) o.ground.cut(k, new Set());
      for (const [k, s] of by) o.ground.cut(k, s);
      cutPieces = new Set(by.keys());
    },
  }, { rockAt: (x, z) => place.materialAt(x, z) === 'rock' });
  // lane/open-fire's world.showMoves draws the bolts itself where it is on (its view is mounted first)
  const magic = scene.getMeshByName('adv_bolt_none') ? null : bindMagicView({ scene, bus: host.bus, magic: host.magic, actors: host.world.actors, localPlayerId: host.playerId });

  const kept = { heavy: false, magic: false, slot: null as number | null };
  changeUi.open(LENT_SPELLS.map((id) => ({ id, name: host.magic.spells.get(id)?.name ?? id, element: id.slice(5) })));
  return {
    field, view, events,
    keep(inp) { kept.heavy = inp.attackHeavy; kept.magic = inp.magic; kept.slot = inp.magicSlot; },
    give(inp) {
      const tap = changeUi.take();   // a button on the page: that spell, now; or the slam
      inp.attackHeavy = kept.heavy || tap === 'slam'; inp.magic = kept.magic || typeof tap === 'number'; inp.magicSlot = typeof tap === 'number' ? tap : kept.slot;
      if (caster.slamming) inp.magic = false;
      caster.press(inp, host.player);
    },
    frame(dt) {
      view.sync(dt); magic?.sync();
      const e = host.player.stats.energy;
      changeUi.set(host.magic.selectedSlot(host.playerId), e.max > 0 ? e.cur / e.max : 0);
    },
    dispose() { offTick(); caster.dispose(); view.dispose(); magic?.dispose(); dropGroundChange(field); changeUi.close(); },
  };
}
