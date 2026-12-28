/**
 * LANTERNSIDE, PHASE 8 "LIFE I: PEOPLE" — the meshes, the rings and the people (lane/city-c8; what stands where:
 * cityLifePlaces.ts; who is where: cityLifePeople.ts).
 *
 *   near mesh  ONE small mesh (vertex colour, no texture, no file) of the five places' near parts and the court posters and trophy
 *              case, built only from the pieces the near rings hold (C3's near-only rule, per piece; city-c5's view), so it is one
 *              draw where any of them is near and none elsewhere; repainted when the walls' cards arrive (each frame a card's
 *              accent, an empty frame dark). Hidden in Venice's park on a phone (city.phoneParkQuiet).
 *   rings      instances of Venice's `venice_ring`, one at a time: the nearest within LIFE_RING_SHOW_M.
 *   people     one shipped crowd (visual/crowd: baked bodies, thin instances, no shadow) per stand that has anyone in this day part,
 *              mounted when the player comes within reach and let go past it (a phone: PHONE_NEAR_M, a few people, one body;
 *              `city.lifePhonePeople` 0 none). Desktop and TV also get the pickup run on the Commons Courts: Venice's court-life
 *              shootaround (its shooter, rebounder and ball; the shipped NPC hooper) turned onto court A's east hoop, spawned within
 *              PICKUP_NEAR_M and let go past it. The bleacher cheers a make. Nothing here is solid.
 *   day part   read at mount and once a minute; a change re-lays the stands.
 */

import { Color3, InstancedMesh, Mesh, MeshBuilder, PBRMaterial, StandardMaterial, TransformNode, Vector3, type Scene } from '@babylonjs/core';
import { cellKey, cityTiersAround, ringsFor, streamCentre, type CityCell } from './cityLayout';
import { Geo } from './cityView';
import {
  EMPTY_PAINT, LIFE_RING_SHOW_M, fixtureNearOf, fixturePieceOf, lifeNearOf, lifePieceOf,
  type LifeDoor, type LifeFixture, type LifePaint,
} from './cityLifePlaces';
import {
  DESKTOP_NEAR_M, LIFE_STANDS, PHONE_MAX_PEOPLE, PHONE_NEAR_M, PICKUP_COURT, PICKUP_NEAR_M, dayPartOf, pickupOn, standCount, standSeats,
  type DayPart, type ExtraStands, type LifeStand,
} from './cityLifePeople';
import { mountCrowd, type CrowdHandle } from '@/lib/babylon/visual/crowd/crowdStands';
import type { CrowdVenue } from '@/lib/babylon/visual/crowd/crowdLayout';
import type { ReactionKind } from '@/lib/babylon/visual/crowd/crowdReact';   // quality pass 13
import { CharacterPipeline } from '@/lib/babylon/core/characterPipeline';
import type { SpawnedCharacter } from '@/lib/babylon/core/CharacterLibrary';
import { DUNK_CONFIG } from '@/lib/babylon/modes/modeConfigs';
import { CourtShootaround } from '@/lib/adventure/venice/courtLife';
import type { Spot } from '@/lib/adventure/venice/layout';

/** The near mesh's geometry for these places and fixtures (pure apart from Babylon's colour maths; the tests count it). */
export function lifeNearGeometry(doors: readonly LifeDoor[], fixtures: readonly LifeFixture[], paint: LifePaint = EMPTY_PAINT): Geo {
  const g = new Geo();
  for (const n of [...doors.map((d) => lifeNearOf(d, paint)), ...fixtures.map(fixtureNearOf)]) {
    for (const p of n.patches) g.ground(p);
    for (const b of n.boxes) g.box(b);
  }
  return g;
}

/** The places and fixtures on near pieces for a player at (x, z) on a tier (the view's rule; the budget test reads it too). */
export function lifeNearAt(doors: readonly LifeDoor[], fixtures: readonly LifeFixture[], x: number, z: number, tier: string): { doors: LifeDoor[]; fixtures: LifeFixture[] } {
  const tiers = cityTiersAround(x, z, ringsFor(tier));
  const near = ([k, r]: [number, number]) => (tiers.get(cellKey(k, r)) ?? 'far') !== 'far';
  return { doors: doors.filter((d) => near(lifePieceOf(d))), fixtures: fixtures.filter((f) => near(fixturePieceOf(f))) };
}

/** The one ring shown for a player at (x, z): the nearest within LIFE_RING_SHOW_M, else none. */
export function lifeRingShown(doors: readonly LifeDoor[], x: number, z: number): string | null {
  let best: string | null = null, bd = LIFE_RING_SHOW_M;
  for (const d of doors) { const r = Math.hypot(d.ring[0] - x, d.ring[1] - z); if (r <= bd) { bd = r; best = d.id; } }
  return best;
}

/** How far past its reach a stand or the pickup run is kept before it is let go (m): no mount-and-drop at the edge. */
export const LET_GO_M = 30;

/** The stands to draw for a player at (x, z) in a day part (pure: the view's rule, tested): each with how many people. A stand in
 *  `kept` (drawn already) is kept to its reach + LET_GO_M. A phone takes the nearest whole stands up to PHONE_MAX_PEOPLE in all. */
export function standsNear(x: number, z: number, part: DayPart, phone: boolean, phonePeople: boolean, kept: ReadonlySet<string> = new Set(), extra?: ExtraStands, maxPeople: number = PHONE_MAX_PEOPLE): Array<{ stand: LifeStand; n: number }> {   // lane/city-c10: maxPeople (the six less the friends drawn)
  if (phone && !phonePeople) return [];
  const reach = phone ? PHONE_NEAR_M : DESKTOP_NEAR_M;
  const near: Array<{ stand: LifeStand; n: number; d: number }> = [];
  for (const st of extra ? [...LIFE_STANDS, ...extra.stands] : LIFE_STANDS) {   // lane/city-c9: and the routines' stands (same caps)
    const d = Math.hypot((st.a[0] + st.b[0]) / 2 - x, (st.a[2] + st.b[2]) / 2 - z);
    if (d > reach + (kept.has(st.id) ? LET_GO_M : 0)) continue;
    const n = standCount(st.id, part, phone, extra);
    if (n > 0) near.push({ stand: st, n, d });
  }
  if (!phone) return near.map(({ stand, n }) => ({ stand, n }));
  near.sort((a, b) => a.d - b.d);
  const out: Array<{ stand: LifeStand; n: number }> = [];
  let total = 0;
  for (const w of near) if (total + w.n <= Math.min(PHONE_MAX_PEOPLE, maxPeople)) { out.push({ stand: w.stand, n: w.n }); total += w.n; }
  return out;
}

/** The crowds the stands are drawn as (pure, tested). A desktop: one crowd per stand, as laid. A phone: its few stands as ONE crowd
 *  of one block (every seat under one stand name): one mesh, one draw. (Each block's Mesh.clone also deep-copied its body's float
 *  animation texture, ~0.17 MB left on the GPU; the life's crowds clone without it, crowdStands `shareVat`.) */
export const PHONE_CROWD_STAND = 'city_life_phone';
export function crowdGroups(want: ReadonlyArray<{ stand: LifeStand; n: number }>, phone: boolean): Array<{ key: string; stands: Array<{ stand: LifeStand; n: number }>; n: number }> {
  if (!phone) return want.map((w) => ({ key: w.stand.id, stands: [w], n: w.n }));
  if (!want.length) return [];
  return [{ key: want.map((w) => w.stand.id).join('+'), stands: [...want], n: want.reduce((a, w) => a + w.n, 0) }];
}

export interface LifeView {
  stream(x: number, z: number): void;
  frame(dt: number, x: number, z: number): void;
  /** The phone's quiet rule (Venice's park): false hides the mesh, the ring and the people. */
  setOn(on: boolean): void;
  /** The walls' cards arrived (or changed): repaint the frames. */
  setPaint(p: LifePaint): void;
  stats(): { places: number; fixtures: number; tris: number; ring: string | null; part: DayPart; stands: string[]; crowds: number; people: number; drawn: number; pickup: boolean; pickupBodies: number };
  /** quality pass 13 (city.peopleReact): the people drawn now, seat by seat (who they are: cityReact.peopleOfSeats). */
  seats(): LifeSeat[];
  /** quality pass 13: turn or shift one person (null: back as laid), and have one clap or cheer (the crowd's own clips). */
  poseSeat(stand: string, i: number, pose: { yaw: number; dx?: number; dz?: number } | null): void;
  stirSeat(stand: string, i: number, kind: ReactionKind, strength?: number): void;
  dispose(): void;
}
/** quality pass 13: one drawn person: the stand, the seat along it (standSeats' order), where and how they stand. */
export interface LifeSeat { stand: string; i: number; pos: readonly [number, number, number]; yaw: number; posture: 'standing' | 'seated' }

export interface LifeViewOpts {
  tier: string;
  streamOn: boolean;
  doors: readonly LifeDoor[];
  fixtures: readonly LifeFixture[];
  phonePeople: boolean;
  /** The day part's source (tests and probes hand one in; the city reads the clock and `?daypart=`). */
  partNow?: () => DayPart;
  /** lane/city-c9 (city.lifeTime): the daily routines' stands; absent = city-c8's stands exactly. */
  extra?: ExtraStands;
  /** lane/city-c10 (city.presence): how many of a phone's six people your party's figures take now (absent = 0: city-c8's six). */
  reserve?: () => number;
}

/** How often the day part is read again (s). */
const PART_EVERY_S = 60;

export function mountLifeView(scene: Scene, parent: TransformNode, o: LifeViewOpts): LifeView {
  const phone = o.tier === 'mobile';
  const partNow = o.partNow ?? (() => dayPartOf(typeof window !== 'undefined' ? window.location.search : '', new Date()));
  const mat = new StandardMaterial('city_life_mat', scene);
  mat.specularColor = new Color3(0.04, 0.04, 0.04);
  let mesh: Mesh | null = null, nearKey = '', tris = 0, places = 0, fixtures = 0, centre: CityCell | null = null, on = true, shown: string | null = null;
  let paint: LifePaint = EMPTY_PAINT, near: { doors: LifeDoor[]; fixtures: LifeFixture[] } = { doors: [], fixtures: [] };
  let part = partNow(), partSec = 0, disposed = false;

  // ── the rings ──
  const rings = new Map<string, InstancedMesh>();
  const master = scene.getMeshByName('venice_ring');
  if (master instanceof Mesh) for (const d of o.doors) {
    const i = master.createInstance(`venice_ring_${d.id}`); i.parent = parent; i.position.set(d.ring[0], 0.08, d.ring[1]); i.isPickable = false; i.setEnabled(false); rings.set(d.id, i);
  }

  // ── the near mesh ──
  const build = (force = false): void => {
    const key = [...near.doors.map((d) => d.id), ...near.fixtures.map((f) => f.id)].join(',');
    if (key === nearKey && !force) return;
    nearKey = key;
    mesh?.dispose(); mesh = null; tris = 0; places = near.doors.length; fixtures = near.fixtures.length;
    const g = lifeNearGeometry(near.doors, near.fixtures, paint);
    if (g.empty) return;
    const m = g.mesh('city_life_near', scene);
    m.parent = parent; m.isPickable = false; m.material = mat; m.freezeWorldMatrix(); m.doNotSyncBoundingInfo = true; m.setEnabled(on);
    mesh = m; tris = g.idx.length / 3;
  };

  // ── the people ──
  const crowds = new Map<string, { crowd: CrowdHandle; n: number; stands: string[]; ready: boolean; refs: LifeSeat[] }>();   // quality pass 13: refs (each seat's stand and place along it)
  const venueOf = (st: LifeStand): CrowdVenue => {
    const cx = (st.a[0] + st.b[0]) / 2, cy = (st.a[1] + st.b[1]) / 2, cz = (st.a[2] + st.b[2]) / 2;
    // no camera line (the city's camera walks anywhere); every seat is laid at dist 0, so each is a body, never a card
    return { stands: [], focus: [st.focus[0], st.focus[1], st.focus[2]], camera: { at: [cx, 0, cz], into: [0, 1], margin: -1e4 }, eye: [cx, cy + 1.7, cz] };
  };
  const drawnStands = (): Set<string> => new Set([...crowds.values()].flatMap((c) => c.stands));
  const people = (x: number, z: number): void => {
    if (disposed) return;
    const want = on ? standsNear(x, z, part, phone, o.phonePeople, drawnStands(), o.extra, PHONE_MAX_PEOPLE - (o.reserve?.() ?? 0)) : [];   // lane/city-c9: o.extra; lane/city-c10: the friends' places
    const groups = crowdGroups(want, phone);
    for (const [key, c] of crowds) {
      // let go when out of reach (+ LET_GO_M), out of the phone's count, or re-laid by the day part
      if (!groups.some((g) => g.key === key && g.n === c.n)) { c.crowd.dispose(); crowds.delete(key); }
    }
    for (const g of groups) {
      if (crowds.has(g.key)) continue;
      // a desktop's crowd at its own tier; a phone's as real baked bodies too (the crowd's phone tier is cut-out cards only, which
      // the owner turned down: Venice's V2 rule), so few that this is all it draws
      const seats = g.stands.flatMap((w) => standSeats(w.stand, w.n, phone)).map((s) => (phone ? { ...s, stand: PHONE_CROWD_STAND } : s));
      const crowd = mountCrowd(scene, venueOf(g.stands[0].stand), { tier: phone ? 'desktop' : o.tier, seed: 41, seats, shareVat: true });
      const refs: LifeSeat[] = [];   // quality pass 13: the crowd's seats in its own order (a phone's one crowd holds several stands)
      { let k = 0; for (const w of g.stands) for (let i = 0; i < w.n; i++, k++) refs.push({ stand: w.stand.id, i, pos: seats[k].pos, yaw: seats[k].yaw, posture: seats[k].posture }); }
      const entry = { crowd, n: g.n, stands: g.stands.map((w) => w.stand.id), ready: false, refs };
      crowds.set(g.key, entry);
      void crowd.ready.then((ok) => { entry.ready = ok; }, () => {});
    }
  };

  // ── the pickup run (desktop and TV only): Venice's shootaround on court A's east hoop ──
  // The shootaround is laid out for a Venice court (its hoop toward −z from the spot); a node turns it onto the city court, whose
  // hoops face along x: local −z → world +x (yaw −π/2), the rim landing on court A's east rim.
  const SPOT: Spot = { id: 'city.life.pickup', label: '', district: 'commons', at: [0, 0], radius: 0, modes: [], route: '', kind: 'court' };
  type Pickup = { node: TransformNode; run: CourtShootaround; ball: Mesh; ballMat: PBRMaterial; shooter: SpawnedCharacter | null; rebounder: SpawnedCharacter | null; dead: boolean };
  let pickup: Pickup | null = null;
  const startPickup = (): void => {
    const run = new CourtShootaround(SPOT, true, 17);
    const node = new TransformNode('city_life_pickup', scene);
    node.parent = parent;
    node.rotation.y = -Math.PI / 2;
    node.position.set(PICKUP_COURT.x + run.rim[2], 0, PICKUP_COURT.z - run.rim[0]);   // local (rx, rz) → world (P.x − rz, P.z + rx)
    const ballMat = new PBRMaterial('city_life_ball_mat', scene);
    ballMat.albedoColor = Color3.FromHexString('#D9622B'); ballMat.metallic = 0; ballMat.roughness = 0.7;
    const ball = MeshBuilder.CreateSphere('city_life_ball', { diameter: 0.24, segments: 10 }, scene);
    ball.material = ballMat; ball.parent = node; ball.isPickable = false;
    const p: Pickup = { node, run, ball, ballMat, shooter: null, rebounder: null, dead: false };
    pickup = p;
    const spawn = (at: [number, number], yaw: number, clip: string, tint: string): Promise<SpawnedCharacter | null> =>
      CharacterPipeline.spawnNpc(scene, DUNK_CONFIG.heroUrl, { position: new Vector3(at[0], 0, at[1]), yawRad: yaw, tint, startClip: clip, modeId: 'venice_hub' })
        .then((c) => { if (p.dead) { c.dispose(); return null; } c.root.parent = node; c.root.position.set(at[0], 0, at[1]); c.root.rotation.y = yaw; return c; })
        .catch((e) => { console.warn('[CITY] pickup body', (e as Error)?.message ?? e); return null; });
    const [sx, sz] = run.spots[0];
    void spawn([sx, sz], Math.atan2(run.rim[0] - sx, run.rim[2] - sz), 'bball_dribble_idle', '#10B981').then((b) => { p.shooter = b; });
    void spawn(run.rebounder, Math.atan2(sx - run.rebounder[0], sz - run.rebounder[1]), 'bball_idle_stand', '#F59E0B').then((b) => { p.rebounder = b; });
  };
  const stopPickup = (): void => {
    if (!pickup) return;
    pickup.dead = true;
    pickup.shooter?.dispose(); pickup.rebounder?.dispose();
    pickup.ball.dispose(); pickup.ballMat.dispose(); pickup.node.dispose();
    pickup = null;
  };
  const pickupStep = (dt: number, x: number, z: number): void => {
    const d = Math.hypot(PICKUP_COURT.x - x, PICKUP_COURT.z - z);
    const want = on && pickupOn(part, phone);
    if (!pickup && want && d < PICKUP_NEAR_M) startPickup();
    else if (pickup && (!want || d > PICKUP_NEAR_M + LET_GO_M)) stopPickup();
    if (!pickup) return;
    const f = pickup.run.step(dt);
    pickup.ball.position.set(f.ball[0], f.ball[1], f.ball[2]);
    const sh = pickup.shooter, rb = pickup.rebounder, rim = pickup.run.rim;
    if (sh) {
      sh.root.position.set(f.shooter[0], 0, f.shooter[1]);
      sh.root.rotation.y = Math.atan2(rim[0] - f.shooter[0], rim[2] - f.shooter[1]);
      if (f.shooterClip) sh.animator.play(f.shooterClip, { loop: f.shooterClip === 'bball_dribble_idle', fadeSec: 0.2 });
    }
    if (rb && f.rebounderClip) rb.animator.play(f.rebounderClip, { loop: f.rebounderClip === 'bball_idle_stand', fadeSec: 0.2 });
    // watching others play: the bleacher cheers a make
    if (f.cue && (f.cue.name === 'swish' || f.cue.name === 'rattle')) crowds.get('courts.bleacher')?.crowd.react('make', 0.6);
  };

  let last = { x: 0, z: 0 };
  return {
    stream(x, z) {
      last = { x, z };
      const r = on ? lifeRingShown(o.doors, x, z) : null;
      if (r !== shown) { if (shown) rings.get(shown)?.setEnabled(false); shown = r; if (r) rings.get(r)?.setEnabled(true); }
      if (!o.streamOn) { if (!centre) { centre = [0, 0]; near = { doors: [...o.doors], fixtures: [...o.fixtures] }; build(); } }
      else {
        const c = streamCentre(centre, x, z);
        if (!centre || c[0] !== centre[0] || c[1] !== centre[1]) { centre = c; near = lifeNearAt(o.doors, o.fixtures, x, z, o.tier); build(); }
      }
      people(x, z);
    },
    frame(dt, x, z) {
      partSec += dt;
      if (partSec >= PART_EVERY_S) { partSec = 0; const p = partNow(); if (p !== part) { part = p; people(x, z); } }
      pickupStep(dt, x, z);
    },
    setOn(v) {
      if (v === on) return;
      on = v; mesh?.setEnabled(v);
      if (!v && shown) { rings.get(shown)?.setEnabled(false); shown = null; }
      people(last.x, last.z);
      if (!v) stopPickup();
    },
    setPaint(p) { paint = p; build(true); },
    stats: () => ({ places, fixtures, tris, ring: shown, part, stands: [...drawnStands()], crowds: crowds.size, people: [...crowds.values()].reduce((a, c) => a + c.n, 0), drawn: [...crowds.values()].filter((c) => c.ready).reduce((a, c) => a + c.crowd.meshes().length, 0), pickup: !!pickup, pickupBodies: (pickup?.shooter ? 1 : 0) + (pickup?.rebounder ? 1 : 0) }),
    seats: () => [...crowds.values()].filter((c) => c.ready).flatMap((c) => c.refs),   // quality pass 13
    poseSeat(stand, i, pose) { for (const c of crowds.values()) { const k = c.refs.findIndex((r) => r.stand === stand && r.i === i); if (k >= 0) c.crowd.poseSeat(k, pose); } },
    stirSeat(stand, i, kind, strength) { for (const c of crowds.values()) { const k = c.refs.findIndex((r) => r.stand === stand && r.i === i); if (k >= 0) c.crowd.reactSeat(k, kind, strength); } },
    dispose() {
      disposed = true;
      stopPickup();
      for (const c of crowds.values()) c.crowd.dispose();
      crowds.clear();
      for (const r of rings.values()) r.dispose();
      mesh?.dispose(); mat.dispose();
    },
  };
}
