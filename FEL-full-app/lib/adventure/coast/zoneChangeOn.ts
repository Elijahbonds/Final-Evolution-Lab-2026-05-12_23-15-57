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
import { drawChange } from '@/lib/babylon/visual/magicFx/worldMarks';
import { ChangeCaster, type ChangeEvent } from '@/lib/adventure/change/cast';
import { changeUi } from '@/lib/adventure/change/ui';
import { REACT, react } from '@/lib/adventure/change/react';
import type { Op, Source } from '@/lib/adventure/change/table';
import { worldChangeReactOn } from '@/lib/adventure/change/reactOn';
import { LAMP, OldLamps } from './zoneLamps';
import { mountLamps } from './zoneLampsOn';
import { mountShared } from '@/lib/adventure/change/shared/sharedOn';
import { ChangeField } from '@/lib/adventure/change/state';
import { QUAD_M } from '@/lib/adventure/change/patch';
import { mountChangeView, type ChangeView } from '@/lib/adventure/change/view';
import { coastKeepOuts, coastPlace } from './zoneChange';
import { WORLD_BREAKS, propId } from './zoneBreaks';
import { EDGE_M, GreyLand, WORLD_RESTORE, drain, type Hollow } from './zoneGrey';
import { mountCoastBreaks, type CoastBreaks } from './zoneBreaksOn';
import { FINE_DIV, type ZoneGround, type ZoneView } from './zoneView';
import { PIECE_M, dropGroundChange, inZoneAt, pieceAt, pieceKey, pieceRect, setGroundChange, terrainY, type PropPlace } from './zoneLayout';

/** world.change: 1 = magic and slams change the Coast's ground; 0 = the Coast as before. Ships 1: the owner approved the film, 2026-12-28. */
export const WORLD_CHANGE = 1;
/** Things break only where the ground changes too. */
export const worldBreaksOn = (): boolean => worldChangeOn() && feel('world.breaks', WORLD_BREAKS) >= 0.5;
export const worldRestoreOn = (): boolean => worldChangeOn() && feel('world.restore', WORLD_RESTORE) >= 0.5;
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
  /** What the camera must not look through: raised stone, the ring, the crates (host/camBoxes). */
  camBoxes(): { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number }[];
  view: ChangeView;
  breaks: CoastBreaks | null;
  events: ChangeEvent[];
  dispose(): void;
}

export interface CoastChangeOptions {
  field: ChangeField;
  ground: ZoneGround;
  dressing: ZoneView['dressing'];
  juice: { shake(amp?: number, ms?: number): void } | null;
  animals?: () => readonly { x: number; z: number }[];
  extraProps?: readonly PropPlace[];
  /** lane/world-integrate: is the Coast the ground you are on now (it may stand in the city's scene, out of sight)? Absent = always. */
  active?: () => boolean;
  /** lane/world-integrate: your hands are full (the plane): no spell is cast and the spell buttons are put away. */
  busy?: () => boolean;
  /** The hollows already in colour (the save), and what to do when one comes back. */
  colour?: { mask: number; back: (h: Hollow, done: number, of: number) => void };
}

/** The field must exist before the host asks for the ground: mounted first, handed in here. */
export function coastField(glass: boolean): ChangeField { const f = new ChangeField(coastKeepOuts(glass)); setGroundChange(f); return f; }

export function mountCoastChange(scene: Scene, host: AdventureHost, o: CoastChangeOptions): CoastChange {
  const { field } = o;
  const energy = (n: number): void => { const e = host.player.stats.energy; e.cur = Math.min(e.max, e.cur + n); };
  const grey = worldRestoreOn() ? new GreyLand(o.colour?.mask ?? 0) : null;
  const breaks = worldBreaksOn() ? mountCoastBreaks(scene, o.dressing.relay, {
    extraProps: o.extraProps, give: energy, shake: (a, ms) => o.juice?.shake(a, ms),
    bloomAt: (x, z) => { field.add({ k: 'bloom', x, z, y: terrainY(x, z), r: 2.6, len: 0, yaw: 0, h: 0, src: 'light' }); },
  }) : null;
  if (grey) {
    o.ground.grade((c, x, z) => drain(c, grey.at(x, z)));
    for (const h of grey.list) o.ground.recolor(h.x, h.z, h.r + EDGE_M);
  }
  // how each prop stands: nothing grows in the grey (a bush springs up as the colour reaches it), then what broke
  if (grey || breaks) {
    if (grey) o.dressing.fade((x, z) => grey.at(x, z));
    o.dressing.look((p) => {
      const g = grey && p.model === 'bush' ? grey.at(p.x, p.z) : 0;
      if (g > 0.02) return g > 0.95 ? [] : [{ ...p, scale: p.scale * (1 - g) }];
      return breaks ? breaks.look(p) : null;
    });
    o.dressing.relay();
  }
  const b = breaks?.breaks;
  if (b && grey) b.asleep = (t) => t.kind === 'bush' && grey.at(t.x, t.z) > 0.5;
  // world.changeReact: the old lamps, and changes that act on each other
  const reacts = worldChangeReactOn(), lamps = reacts ? new OldLamps((l, lit, of) => {
    energy(LAMP.atOnce); changeUi.say(lit >= of ? 'Every old lamp is lit. Rest by one for energy.' : `A lamp wakes: ${lit} of ${of}`);
    at.set(l.x, l.y + LAMP.h - 0.4, l.z); EffectsKit.burst(scene, at, 'sparks', 1.3, '#ffd75e');
  }) : null, lampsView = lamps ? mountLamps(scene, lamps) : null;
  // with things that stand, the ground a body meets is the changed land and their tops
  const topOf = (x: number, z: number, pad = 0): number | null => { const p = b?.topAt(x, z, pad) ?? null, q = lamps?.topAt(x, z, pad) ?? null; return p === null ? q : q === null ? p : Math.max(p, q); };
  const solid = b || lamps ? { land: field.land.bind(field), over: (x: number, z: number, y: number) => Math.max(field.over(x, z, y), topOf(x, z) ?? -Infinity), raisedAt: (x: number, z: number, pad = 0) => field.raisedAt(x, z, pad) || topOf(x, z, pad) !== null } : null;
  if (solid) setGroundChange(solid);
  const bare = coastPlace({ extra: o.extraProps, animals: o.animals, ...(grey ? { grey: (x: number, z: number) => grey.at(x, z) } : {}), ...(b ? { gone: (p: PropPlace) => !b.whole(propId(p)), stops: (x: number, y: number, z: number) => b.stops(x, y, z) } : {}) });
  // no stone comes up under a lamp, no hole opens at its foot, and a bolt stops on it
  const place = lamps ? { ...bare, propDist: (x: number, z: number) => Math.min(bare.propDist(x, z), lamps.distTo(x, z)), someoneAt: (x: number, z: number, r: number) => bare.someoneAt(x, z, r) || lamps.distTo(x, z) < r + 0.3, stops: (x: number, y: number, z: number) => lamps.stops(x, y, z) || !!bare.stops?.(x, y, z) } : bare;
  const here = o.active ?? ((): boolean => true), mine = (id: string): boolean => here() && (id === host.playerId || id === host.partnerId);
  /** Flowers waiting for the colour to reach them. */
  const toOpen: [number, number][] = [];
  const events: ChangeEvent[] = [], at = new Vector3();
  const burst = (e: { x: number; y: number; z: number }, kind: 'dust' | 'sparks', k: number, tint?: string): void => { at.set(e.x, e.y + 0.15, e.z); EffectsKit.burst(scene, at, kind, k, tint); };
  const caster = new ChangeCaster({
    field, place, mine, actorOf: (id) => host.world.actors.get(id), bolts: host.magic.bolts, bus: host.bus, ...(b ? { strike: (src, x, z, force) => b.hit(src, x, z, force, host.tSec).length > 0 } : {}), shapeOf: (id) => host.magic.spells.get(id)?.shape,
    ...(reacts ? { react: (src: Source, x: number, z: number, ops: readonly Op[]) => {
      const q = react(field, src, x, z, ops); if (src === 'water') b?.douse(x, z, REACT.waterM);
      lamps!.touch(src, x, z, host.tSec); for (const p of q.reached) lamps!.touch(src, p.x, p.z, host.tSec, p.r - LAMP.wakeM + 0.3);
      return q;
    } } : {}),
    onEvent: (e) => {
      events.push(e); if (events.length > 40) events.shift();
      if (grey && e.src === 'light') {
        const h = grey.touch(e.x, e.z, host.tSec);
        if (h) {
          for (const [dx, dz] of [[0, 0], [5.5, 3], [-4, 5.5], [-3, -6]]) { const x = h.x + dx, z = h.z + dz; if (place.materialAt(x, z) !== 'water') toOpen.push([x, z]); }
          changeUi.say(`Colour is back: ${grey.done} of ${grey.list.length}`); o.colour?.back(h, grey.done, grey.list.length);
        }
      }
      // lane/magic-fx (fx.magicOne): its own picture of the event; the shakes stay. 0 = it answers false and the sparks below are drawn
      if (drawChange(scene, e)) {
        if (e.kind === 'refused') changeUi.note(); else if (e.kind === 'slam') o.juice?.shake(0.16, 200); else if (e.kind === 'raise') o.juice?.shake(0.07, 220);
        else if (e.ops.includes('crater')) o.juice?.shake(0.08, 160);
        return;
      }
      if (e.kind === 'refused') { changeUi.note(); return; }
      if (e.kind === 'slam') { burst(e, 'dust', 2, '#d9c39a'); o.juice?.shake(0.16, 200); }
      else if (e.kind === 'raise') { burst(e, 'dust', 1.8, '#cbb189'); o.juice?.shake(0.07, 220); }
      else if (e.src !== 'slam') burst(e, 'sparks', e.kind === 'path' ? 1.4 : 1.2, ELEMENT_TINT[e.src]);
      if (e.ops.includes('crater') && e.kind === 'land') { burst(e, 'dust', 1.6, '#cbb189'); o.juice?.shake(0.08, 160); }
    },
  });
  const shared = mountShared(field, 'coast', false);   // world.changeShared (0 = null)
  const offTick = host.onTick(() => { field.step(host.tSec, here() ? bodies() : []); if (here()) { caster.step(host.player); shared?.step(); } });
  function* bodies(): Iterable<{ x: number; z: number }> { for (const a of host.world.actors.values()) yield a.pos; }

  // which 2 m squares are out of the drawn land, by piece
  let cutPieces = new Set<string>(), upKey = '', upRev = 0;
  const pieceOfQuad = (i: number, j: number): [number, number] => pieceAt(i * QUAD_M + 1, j * QUAD_M + 1);
  const view = mountChangeView(scene, field, {
    material: o.ground.material, uvM: PIECE_M, color: o.ground.color, trueY: terrainY,
    cornerY: o.ground.drawnAt,
    open: (i, j) => inZoneAt(i * QUAD_M + 1, j * QUAD_M + 1) && o.ground.fineOn(pieceKey(...pieceOfQuad(i, j))),
    rev() {
      // the pieces whose 2 m mesh is up under a change: when that moves, the patch is laid again
      const key = field.list.map((s) => (o.ground.fineOn(pieceKey(...pieceAt(s.x, s.z))) ? '1' : '0')).join('') + o.ground.seams();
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
  const openBar = (): void => changeUi.open(LENT_SPELLS.map((id) => ({ id, name: host.magic.spells.get(id)?.name ?? id, element: id.slice(5) })));
  openBar(); let barOff = false;
  let paintSec = 0, told = 0, lampTold = false;
  (scene.metadata ??= {}).felCoastChange = { field, lamps };   // the probe seam
  return {
    field, view, events, breaks,
    camBoxes() {
      const out = (b?.things ?? []).filter((t) => t.half > 0 && b!.whole(t.id)).map((t) => ({ minX: t.x - t.half, maxX: t.x + t.half, minY: t.y, maxY: t.y + t.h, minZ: t.z - t.half, maxZ: t.z + t.half }));
      for (const s of field.list) {
        if (s.k !== 'wall' && s.k !== 'pillar') continue;
        // a wall at an angle is a row of small boxes, not one big one
        const n = s.k === 'wall' ? Math.ceil(s.len) : 1, w = s.k === 'wall' ? 0.55 : s.r;
        for (let k = 0; k < n; k++) { const q = n > 1 ? ((k + 0.5) / n - 0.5) * s.len : 0, x = s.x + Math.cos(s.yaw) * q, z = s.z - Math.sin(s.yaw) * q; out.push({ minX: x - w, maxX: x + w, minY: s.y, maxY: s.y + s.h, minZ: z - w, maxZ: z + w }); }
      }
      return out;
    },
    keep(inp) { kept.heavy = inp.attackHeavy; kept.magic = inp.magic; kept.slot = inp.magicSlot; },
    give(inp) {
      const tap = changeUi.take();   // a button on the page: that spell, now; or the slam
      inp.attackHeavy = kept.heavy || tap === 'slam'; inp.magic = kept.magic || typeof tap === 'number'; inp.magicSlot = typeof tap === 'number' ? tap : kept.slot;
      if (o.busy?.()) { inp.attackHeavy = kept.heavy; inp.magic = false; inp.magicSlot = null; return; }   // at the plane's stick
      if (caster.slamming) inp.magic = false;
      caster.press(inp, host.player);
    },
    frame(dt) {
      if (grey) {
        const waves = grey.step(host.tSec); paintSec += dt;
        for (let k = toOpen.length - 1; k >= 0; k--) if (grey.at(...toOpen[k]) < 0.1) { const [x, z] = toOpen.splice(k, 1)[0]; field.add({ k: 'bloom', x, z, y: terrainY(x, z), r: 2.6, len: 0, yaw: 0, h: 0, src: 'light' }); }
        const ended = waves.some((h) => grey.settled(h));   // the last picture is never skipped
        if (waves.length && (paintSec > 0.06 || ended)) { paintSec = 0; for (const h of waves) o.ground.recolor(h.x, h.z, h.r + EDGE_M, grey.settled(h)); view.recolor(); o.dressing.relay(); }
        // the first time you walk into each one: what is wrong here, and what helps
        const h = grey.under(host.player.pos.x, host.player.pos.z);
        if (h && !(told & (1 << h.bit))) { told |= 1 << h.bit; changeUi.say('The colour is gone here. Try Bloom.'); }
      }
      if (lamps) {
        const p = host.player.pos; lampsView!.frame(host.tSec, p); energy(lamps.gives(p.x, p.z) * dt);
        if (!lampTold && lamps.darkBy(p.x, p.z)) { lampTold = true; changeUi.say('This old lamp is dark. Light wakes it.'); }
      }
      breaks?.frame(dt, host.tSec, host.player.pos); view.sync(dt); magic?.sync();
      const off = !!o.busy?.();
      if (off !== barOff) { barOff = off; if (off) changeUi.close(); else openBar(); }   // no spell buttons over the plane's
      if (off) return;
      const e = host.player.stats.energy;
      changeUi.set(host.magic.selectedSlot(host.playerId), e.max > 0 ? e.cur / e.max : 0);
    },
    dispose() { o.ground.grade(null); o.dressing.look(null); o.dressing.fade(null); offTick(); shared?.dispose(); caster.dispose(); view.dispose(); breaks?.dispose(); lampsView?.dispose(); magic?.dispose(); dropGroundChange(field); if (solid) dropGroundChange(solid); changeUi.close(); },
  };
}
