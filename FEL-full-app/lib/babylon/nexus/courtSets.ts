// THREE MORE COURTS (owner decision cards 2026-12-26/27, docs/OWNER-DECISIONS.md "Footage, signature moves, courts and 5-on-5 style"):
// "A rec gym", "An outdoor car-park court with a hoop on a vehicle", "A night event court". Plan and measurements:
// docs/SPEC-COURT-LOCATIONS.md "Three more courts".
//
// Each is a court LOCATION (courtLocations.ts): the environment half swapped under the court half, so play, rim and camera are
// untouched. Everything here is built in code from boxes, cylinders and planes: no file is loaded and nothing is copied from the
// owner's footage (its feel was described in words; no mark, name or livery in it is reproduced).
//
// THE COST RULE. A court's whole static set is baked into vertex colours and merged: ONE lit draw and ONE unlit (lamps, neon) draw,
// plus one draw of contact shadows, plus the people. The people are the crowd's own baked bodies (visual/crowd: one draw a body),
// the same ones the 1v1 and 3v3 sideline watchers wear, so a phone loads no second set of bodies. Every mesh is named `__court_…`:
// the light rig never makes a '__' mesh a shadow caster (LightRig), so a ceiling does not put the court in shade, and none is
// pickable, so the ball, the bodies and the camera's occlusion probe never meet the set.
//
// WALLS ARE ONE-SIDED. The two indoor rooms are drawn from the inside only: a camera that stands outside a wall (a replay, the
// high sideline view) looks through it into the room, as a broadcast camera does through a cut-away set.

import { Color3, DynamicTexture, Matrix, Mesh, MeshBuilder, PBRMaterial, RawTexture, StandardMaterial, Texture, TransformNode, Vector3, VertexBuffer } from '@babylonjs/core';
import type { AbstractMesh, Scene } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
import { RIM_HEIGHT_M } from '../core/courtDims';
import { motionPolicy } from '@/lib/a11y/reducedMotion';
import { mountFootprints, type Footprint } from '../visual/GroundDecals';
import { crowdShareVatOn, mountCrowd } from '../visual/crowd/crowdStands';
import { registerStands } from '../visual/crowd/crowdLife';
import { rand01, type Seat } from '../visual/crowd/crowdLayout';
import { SEAT_TOP_M } from '../visual/crowd/crowdClips';
import { MATTE_FLOOR_KEY } from '../scene/GlossyFloor';

// ── the switches (lib/feel-panel/knobs.ts, the block "three more courts") ────────────────────────────────────────────────────
/** `court.recGym` / `court.lotCourt` / `court.nightRun`: 1 = the court is on the picker and can be played; 0 = it is not offered and a
 *  remembered or linked pick of it falls back to Venice. */
export const COURT_REC_GYM = 1;
export const COURT_LOT = 1;
export const COURT_NIGHT_RUN = 1;
/** `court.setPeople`: × how many people stand or sit round the three courts (1 = the table below; 0 = none). */
export const COURT_SET_PEOPLE = 1;
/** `court.phoneLights`: 1 = the crowd at the night court hold lit phones up; 0 = none. */
export const COURT_PHONE_LIGHTS = 1;
/**
 * `court.lotPartnerSkin`: SHIPS 0. The car-park court's vehicle is an original design. With 1 AND a filled LOT_PARTNER_SKIN the
 * vehicle takes a named partner's colours and name instead. Owner rule (docs/OWNER-DECISIONS.md, 2026-12-26/27): it is switched on
 * for players only once the partner's written consent is on file with the owner.
 */
export const COURT_LOT_PARTNER_SKIN = 0;

/** A partner's skin for the car-park vehicle: a name (drawn as plain lettering) and three livery colours. DATA ONLY: no logo art. */
export interface LotPartnerSkin { name: string; body: string; lower: string; stripe: string }
/**
 * THE SLOT. EMPTY ON PURPOSE: no partner's name or colours ship in this file. The owner fills it (a name and three hex colours)
 * and turns `court.lotPartnerSkin` on once written consent is on file (docs/OWNER-DECISIONS.md, "Footage, signature moves, courts
 * and 5-on-5 style").
 */
export const LOT_PARTNER_SKIN: LotPartnerSkin | null = null;

/** The original vehicle's own colours (a teal body over cream with a coral band: nobody's livery). */
export const LOT_VEHICLE_ORIGINAL: Readonly<Omit<LotPartnerSkin, 'name'>> = { body: '#1FA39B', lower: '#F2E8D0', stripe: '#FF6B4A' };

/** Pure: what the vehicle wears. The original unless the switch is on AND the slot holds a usable skin. */
export function lotVehicleSkin(on: boolean, slot: LotPartnerSkin | null = LOT_PARTNER_SKIN): { partner: boolean; name: string; body: string; lower: string; stripe: string } {
  const hex = (h: unknown): h is string => typeof h === 'string' && /^#[0-9a-fA-F]{6}$/.test(h);
  if (on && slot && typeof slot.name === 'string' && slot.name.trim() && hex(slot.body) && hex(slot.lower) && hex(slot.stripe)) {
    return { partner: true, name: slot.name.trim().slice(0, 24), body: slot.body, lower: slot.lower, stripe: slot.stripe };
  }
  return { partner: false, name: '', ...LOT_VEHICLE_ORIGINAL };
}

// ── the frame every set is laid out in ──────────────────────────────────────────────────────────────────────────────────────
/** The court a set is built round, in the venue root's frame: the painted ground's rectangle and where the hoop's post stands.
 *  The hoop is at the −z end; the play runs out along +z and the play cameras stand off +x and +z. */
export interface CourtFrame { x0: number; x1: number; z0: number; z1: number; hoopZ: number }
/** The line behind the hoop that nothing of a set may cross toward the court: the baseline, or just behind the post. */
export const backLine = (f: CourtFrame): number => Math.min(f.z0, f.hoopZ - 0.6);

/** The three specs' frames (venueSpecs.ts: ground size and offset, the hoop prop's z), for the tests and the plan. */
export const SPEC_FRAMES: Readonly<Record<string, CourtFrame>> = {
  basketball_h2h: { x0: -8, x1: 8, z0: -1.9, z1: 17.1, hoopZ: -1.32 },
  basketball_3v3: { x0: -9, x1: 9, z0: -2.2, z1: 17.8, hoopZ: -1.32 },
  basketball_dunk: { x0: -8, x1: 8, z0: -14, z1: 14, hoopZ: -11 },
};

function readFrame(root: TransformNode): CourtFrame | null {
  const ground = root.getChildMeshes(false).find((m) => m.name === 'venue_ground');
  if (!ground) return null;
  ground.computeWorldMatrix(true);
  const bb = ground.getBoundingInfo().boundingBox, inv = root.computeWorldMatrix(true).clone().invert();
  const lo = Vector3.TransformCoordinates(bb.minimumWorld, inv), hi = Vector3.TransformCoordinates(bb.maximumWorld, inv);
  const hoop = root.getChildTransformNodes(false).find((n) => n.name.startsWith('prop_hoop_'));
  const hz = hoop ? Vector3.TransformCoordinates(Vector3.Zero(), hoop.computeWorldMatrix(true).multiply(inv)).z : lo.z + 0.6;
  return { x0: lo.x, x1: hi.x, z0: lo.z, z1: hi.z, hoopZ: hz };
}

// ── the people ────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** How many people a court has at `court.setPeople` 1: desktop and TV, and a phone (new look and perf numbers, measured against the
 *  phone rows: docs/SPEC-COURT-LOCATIONS.md). A phone's wear the two bodies its sideline watchers already loaded. */
export const SET_PEOPLE: Readonly<Record<SetCourt, { desktop: number; phone: number }>> = {
  recgym: { desktop: 11, phone: 5 },
  lot: { desktop: 26, phone: 10 },
  nightrun: { desktop: 44, phone: 14 },
};
export type SetCourt = 'recgym' | 'lot' | 'nightrun';
/** Where everyone looks (courtWatchers.WATCH_FOCUS: the top of the key). */
const FOCUS = { x: 0, z: 4.5 };
/** The sideline watchers' spots (courtWatchers.WATCHER_SPOTS, both courts): nobody of a set stands within KEEP_OFF_M of one. */
const WATCHER_XZ: ReadonlyArray<readonly [number, number]> = [
  [-9.8, 1.6], [-7.0, -3.7], [-9.9, 7.8], [6.6, -3.8], [-10.3, 1.0], [-6.1, -4.2], [-10.4, 8.5], [-9.8, 11.8], [7.4, -4.4], [-10.2, 12.6],
  [-10.7, 1.2], [-7.0, -3.8], [-10.7, 6.8], [6.6, -3.9], [-11.2, 0.6], [-6.1, -4.3], [-11.2, 7.5], [-10.7, 14.8], [7.4, -4.5], [-11.1, 15.6],
];
export const KEEP_OFF_M = 0.8;
/** Nobody stands behind the board (the owner took the stands off that line on 2026-09-05: a dark bar behind the hoop). */
export const BEHIND_BOARD_HALF_M = 3;

export interface Spot { x: number; z: number; seated?: boolean }

/**
 * Pure: the spots of a ring of people round a court, nearest the play first: the far (−x) sideline, the baseline either side of the
 * board, then the near (+x) baseline corner. `off` is how far the first row stands off the painted ground, `rows` how many rows,
 * `gap` the spacing along a row. Never on the court, never behind the board, never on a sideline watcher's spot, never on the +x
 * sideline past `nearMaxZ` (the high sideline camera stands off +x, behind the play).
 */
export function ringSpots(f: CourtFrame, o: { off: number; rows: number; gap: number; nearMaxZ: number; zMax?: number }): Spot[] {
  const out: Spot[] = [], back = backLine(f), zMax = o.zMax ?? Math.min(f.z1, back + 17);
  const free = (x: number, z: number): boolean => !WATCHER_XZ.some(([wx, wz]) => Math.hypot(wx - x, wz - z) < KEEP_OFF_M);
  for (let r = 0; r < o.rows; r++) {
    const d = o.off + r * 0.95, stagger = (r % 2) * o.gap * 0.5;
    const row: Spot[] = [];
    for (let z = back + 0.6 + stagger; z <= zMax; z += o.gap) row.push({ x: f.x0 - d, z });                     // the far sideline
    for (let x = f.x0 + stagger; x <= f.x1 + 0.01; x += o.gap) if (Math.abs(x) >= BEHIND_BOARD_HALF_M) row.push({ x, z: back - d });   // the baseline
    for (let z = back + 0.6 + stagger; z <= o.nearMaxZ; z += o.gap) row.push({ x: f.x1 + d, z });               // the near baseline corner
    // nearest the top of the key first, so a phone's few are where the play is
    row.sort((a, b) => Math.hypot(a.x - FOCUS.x, a.z - FOCUS.z) - Math.hypot(b.x - FOCUS.x, b.z - FOCUS.z));
    out.push(...row.filter((s) => free(s.x, s.z)));
  }
  return out;
}

/** Pure: spots as crowd seats. `bodies` k: the bodies 0..k−1 in turn; everyone is one stand, so a body is one draw. */
export function spotSeats(spots: readonly Spot[], n: number, bodies: number, seed = 53): Seat[] {
  const k = Math.max(1, Math.min(5, Math.floor(bodies)));
  return spots.slice(0, Math.max(0, n)).map((s, i) => {
    const toFocus = Math.atan2(FOCUS.x - s.x, FOCUS.z - s.z);
    return {
      stand: 'set', pos: [s.x + (rand01(seed, i + 1) - 0.5) * 0.3, 0, s.z + (rand01(seed + 1, i + 1) - 0.5) * 0.3],
      yaw: toFocus + (rand01(seed + 2, i + 1) - 0.5) * 0.5, posture: s.seated ? 'seated' : 'standing', row: 1, along: n > 1 ? i / (n - 1) : 0,
      body: Math.min(k - 1, Math.floor(rand01(seed + 4, i + 1) * k)), phase: rand01(seed + 3, i + 1), dist: 0,   // drawn, not dealt in turn: neighbours on one side were all the same body
    } satisfies Seat;
  });
}

/** Pure: how many people a court gets (the knob × the table, by tier). */
export function setPeopleCount(court: SetCourt, tier: string | undefined, scale: number): number {
  const base = tier === 'mobile' ? SET_PEOPLE[court].phone : SET_PEOPLE[court].desktop;
  return Math.max(0, Math.min(60, Math.round(base * (Number.isFinite(scale) ? Math.max(0, scale) : 0))));
}

// ── the phones held up at the night court ─────────────────────────────────────────────────────────────────────────────────
// PHOTOSENSITIVITY (the repo's rule: lib/babylon/dance/beatBus.ts "no full-frame flash above 3 per second", and reduced motion's
// "no screen flashes", lib/a11y/reducedMotion.ts). These are STEADY lights, not camera flashes: a phone's torch held up. Each one
// only drifts between PHONE_LIGHT.low and 1 of its brightness on its own slow wave (a period of PHONE_LIGHT.minPeriodS seconds or
// longer), so no light ever switches off and on and none changes faster than once in several seconds; each is a few centimetres
// across. Under reduced motion they do not drift at all.
export const PHONE_LIGHT = { low: 0.78, minPeriodS: 3.2, maxPeriodS: 6.4, sizeM: 0.11, upM: 1.98, share: 0.45 } as const;
/** Pure: one phone light's brightness, 0..1, at `t` seconds. `phase` 0..1 is the light's own. Reduced motion: always 1. */
export function phoneLightLevel(t: number, phase: number, reduced: boolean): number {
  if (reduced) return 1;
  const period = PHONE_LIGHT.minPeriodS + (PHONE_LIGHT.maxPeriodS - PHONE_LIGHT.minPeriodS) * phase;
  const w = 0.5 + 0.5 * Math.sin(((t / period) + phase) * Math.PI * 2);
  return PHONE_LIGHT.low + (1 - PHONE_LIGHT.low) * w;
}

// ── the kit: coloured boxes, baked and merged ──────────────────────────────────────────────────────────────────────────────
const PREFIX = '__court_';

class SetKit {
  private readonly lit: Mesh[] = [];
  private readonly glow: Mesh[] = [];
  readonly feet: Footprint[] = [];
  constructor(private readonly scene: Scene, private readonly id: string) {}

  private keep(m: Mesh, hex: string, glow: boolean, at: readonly number[], rot?: readonly number[]): void {
    const c = Color3.FromHexString(hex), k = glow ? c : c.toLinearSpace();   // PBR multiplies the albedo by a LINEAR vertex colour
    const n = m.getTotalVertices(), col = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { col[i * 4] = k.r; col[i * 4 + 1] = k.g; col[i * 4 + 2] = k.b; col[i * 4 + 3] = 1; }
    m.setVerticesData(VertexBuffer.ColorKind, col);
    m.position.set(at[0], at[1], at[2]);
    if (rot) m.rotation.set(rot[0] ?? 0, rot[1] ?? 0, rot[2] ?? 0);
    (glow ? this.glow : this.lit).push(m);
  }
  /** A box `size` [w, h, d] centred at `at`. */
  box(size: readonly [number, number, number], at: readonly [number, number, number], hex: string, o: { rot?: readonly number[]; glow?: boolean } = {}): void {
    this.keep(MeshBuilder.CreateBox('b', { width: size[0], height: size[1], depth: size[2] }, this.scene), hex, !!o.glow, at, o.rot);
  }
  /** A cylinder standing on y unless turned: `d` [top, bottom] diameters. */
  cyl(d: readonly [number, number], h: number, at: readonly [number, number, number], hex: string, o: { rot?: readonly number[]; glow?: boolean; tess?: number } = {}): void {
    this.keep(MeshBuilder.CreateCylinder('c', { diameterTop: d[0], diameterBottom: d[1], height: h, tessellation: o.tess ?? 8 }, this.scene), hex, !!o.glow, at, o.rot);
  }
  ball(d: number, at: readonly [number, number, number], hex: string): void {
    this.keep(MeshBuilder.CreateSphere('s', { diameter: d, segments: 6 }, this.scene), hex, false, at);
  }
  /** A flat floor piece, seen from above. */
  floor(size: readonly [number, number], at: readonly [number, number, number], hex: string): void {
    this.keep(MeshBuilder.CreateGround('g', { width: size[0], height: size[1] }, this.scene), hex, false, at);
  }
  /** A one-sided wall `size` [w, h], centred at `at`, seen from the side `faces` points to ('+z': from the +z side, and so on). */
  wall(size: readonly [number, number], at: readonly [number, number, number], faces: '+z' | '-z' | '+x' | '-x' | 'down', hex: string): void {
    // Babylon's plane is seen from −z; turned so its seen side faces the room
    const rot = faces === '-z' ? [0, 0, 0] : faces === '+z' ? [0, Math.PI, 0] : faces === '+x' ? [0, -Math.PI / 2, 0] : faces === '-x' ? [0, Math.PI / 2, 0] : [-Math.PI / 2, 0, 0];
    this.keep(MeshBuilder.CreatePlane('w', { width: size[0], height: size[1] }, this.scene), hex, false, at, rot);
  }
  foot(x: number, z: number, w: number, d: number, dark = 0.45, y?: number): void { this.feet.push({ x, z, w, d, dark, ...(y === undefined ? {} : { y }) }); }

  /** Merge and mount under `holder`: one lit draw, one unlit draw, one draw of contact shadows. Returns the draws made. */
  build(holder: TransformNode, look: { roughness: number; env: number }): number {
    let draws = 0;
    const scene = this.scene;
    if (this.lit.length) {
      const m = Mesh.MergeMeshes(this.lit, true, true);
      if (m) {
        const mat = new PBRMaterial(`${PREFIX}${this.id}_lit_m`, scene);
        mat.albedoColor = Color3.White(); mat.metallic = 0; mat.roughness = look.roughness; mat.environmentIntensity = look.env;
        m.name = `${PREFIX}${this.id}_lit`; m.material = mat; m.parent = holder; m.isPickable = false; m.receiveShadows = true; m.useVertexColors = true;
        holder.onDisposeObservable.add(() => mat.dispose());
        draws++;
      }
    }
    if (this.glow.length) {
      const m = Mesh.MergeMeshes(this.glow, true, true);
      if (m) {
        const mat = new StandardMaterial(`${PREFIX}${this.id}_glow_m`, scene);
        mat.diffuseColor = Color3.Black(); mat.specularColor = Color3.Black(); mat.emissiveColor = Color3.White(); mat.disableLighting = true;
        m.name = `${PREFIX}${this.id}_glow`; m.material = mat; m.parent = holder; m.isPickable = false; m.useVertexColors = true; m.applyFog = false;
        holder.onDisposeObservable.add(() => mat.dispose());
        draws++;
      }
    }
    if (mountFootprints(scene, this.feet, holder)) draws++;
    return draws;
  }
}

// ── the court's own floor, repainted in place ─────────────────────────────────────────────────────────────────────────────
type G2 = CanvasRenderingContext2D;
const rgb = (hex: string): [number, number, number] => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

/** Pure: how much of a texel is LINE (0 = the court's paint, 1 = its line), from the two colours the court was painted with. */
export function lineShare(p: readonly number[], base: readonly number[], line: readonly number[]): number {
  const d0 = line[0] - base[0], d1 = line[1] - base[1], d2 = line[2] - base[2], dd = d0 * d0 + d1 * d1 + d2 * d2;
  if (dd < 1) return 0;
  return Math.max(0, Math.min(1, ((p[0] - base[0]) * d0 + (p[1] - base[1]) * d1 + (p[2] - base[2]) * d2) / dd));
}

/**
 * The court's markings texture repainted in place (no new texture): `paintBase` draws the new surface on a scratch canvas, and every
 * texel becomes that surface where the court was paint and `lineHex` where it was a line, by the texel's own share of line. So the
 * lines stay exactly where the rules put them (NexusWebScene paintMarkings). False on a canvas-less runtime (nothing is changed).
 */
function repaintCourt(scene: Scene, root: TransformNode, lineHex: string, paintBase: (g: G2, S: number) => void, over?: (g: G2, S: number) => void): PBRMaterial | null {
  const ground = root.getChildMeshes(false).find((m) => m.name === 'venue_ground');
  const gm = ground?.material;
  if (!(gm instanceof PBRMaterial) || !(gm.albedoTexture instanceof DynamicTexture) || typeof document === 'undefined') return null;
  try {
    const tex = gm.albedoTexture, S = tex.getSize().width, g = tex.getContext() as G2;
    const img = g.getImageData(0, 0, S, S), d = img.data;
    const scratch = document.createElement('canvas'); scratch.width = S; scratch.height = S;
    const sg = scratch.getContext('2d') as G2 | null;
    if (!sg) return null;
    paintBase(sg, S);
    const nb = sg.getImageData(0, 0, S, S).data, nl = rgb(lineHex);
    // the paint is the commonest colour (the corner texel: the court's own base), the line the brightest-different one
    const base = [d[4 * (4 * S + 4)], d[4 * (4 * S + 4) + 1], d[4 * (4 * S + 4) + 2]];
    let line = base, far = 0;
    for (let i = 0; i < d.length; i += 4 * 37) { const q = Math.abs(d[i] - base[0]) + Math.abs(d[i + 1] - base[1]) + Math.abs(d[i + 2] - base[2]); if (q > far) { far = q; line = [d[i], d[i + 1], d[i + 2]]; } }
    for (let i = 0; i < d.length; i += 4) {
      const t = lineShare([d[i], d[i + 1], d[i + 2]], base, line);
      d[i] = nb[i] + (nl[0] - nb[i]) * t; d[i + 1] = nb[i + 1] + (nl[1] - nb[i + 1]) * t; d[i + 2] = nb[i + 2] + (nl[2] - nb[i + 2]) * t;
    }
    g.putImageData(img, 0, 0);
    over?.(g, S);
    tex.update(false);
    gm.albedoColor = Color3.White();   // the material multiplied the texture by the court's old paint colour: the new surface is drawn as painted
    return gm;
  } catch (e) { console.warn('[FEL-COURT] the floor kept its paint:', (e as Error)?.message ?? e); return null; }
}

const lcg = (seed: number) => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };

// ── the people, mounted ─────────────────────────────────────────────────────────────────────────────────────────────────
function mountPeople(scene: Scene, holder: TransformNode, court: SetCourt, spots: readonly Spot[]): { seats: Seat[]; draws: number } {
  const tier = (scene.metadata as { felTier?: string } | null)?.felTier;
  const n = setPeopleCount(court, tier, feel('court.setPeople', COURT_SET_PEOPLE));
  if (n <= 0 || !spots.length) return { seats: [], draws: 0 };
  // a phone wears the bodies its sideline watchers wear (art.courtWatchersPhoneBodies ships 2): the bake is the scene's, the first to ask sets it
  const bodies = tier === 'mobile' ? Math.max(1, Math.min(5, Math.floor(feel('art.courtWatchersPhoneBodies', 2)))) : 5;
  const seats = spotSeats(spots, n, bodies);
  try {
    const crowd = mountCrowd(scene, { stands: [], focus: [FOCUS.x, 1, FOCUS.z], eye: [6, 6.8, 13], camera: { at: [0, 0, -1e6], into: [0, 1], margin: 0 } },
      { seats, tier: 'desktop', bodies, reduced: () => motionPolicy().reduced, shareVat: crowdShareVatOn() });
    const off = registerStands(scene, crowd);   // they answer the plays the mic calls (art.crowdReactions)
    holder.onDisposeObservable.add(() => { off(); crowd.dispose(); });
    return { seats, draws: Math.min(bodies, seats.length) };
  } catch (e) { console.warn('[FEL-COURT] the people were not mounted:', (e as Error)?.message ?? e); return { seats: [], draws: 0 }; }
}

/** An indoor floor: no blacktop grain, and told to the one-look surfaces as a COURT (its detail's name says what a painted floor is:
 *  scene/oneLookSurfaces.ts). The detail is a 2x2 texture that changes nothing; without it the floor is "concrete" and takes slab seams. */
function indoorFloor(scene: Scene, holder: TransformNode, gm: PBRMaterial): void {
  const px = new Uint8Array(16); for (let i = 0; i < 4; i++) px.set([128, 128, 255, 128], i * 4);
  const t = RawTexture.CreateRGBATexture(px, 2, 2, scene, false, false, Texture.NEAREST_SAMPLINGMODE);
  t.name = 'fel_ground_detail_court';
  gm.detailMap.texture = t; gm.detailMap.diffuseBlendLevel = 0; gm.detailMap.bumpLevel = 0; gm.detailMap.roughnessBlendLevel = 0; gm.detailMap.isEnabled = true;
  holder.onDisposeObservable.add(() => t.dispose());
}

/** The 3-a-side street set that these three courts do not have: the chain-link cage (posts, rail, wire), the graffiti walls and the
 *  street lamps of court/streetballDressing.ts. That set is built by the mode AFTER the venue, on every court; its team rings, benches
 *  and boombox stay. This names the pieces left out. */
export const STREET_SET_OUTDOORS = /^(court_cage_|court_graffiti_|wall_graffiti_court_graffiti_|pole_stb_|lhead_stb)/;
// (`wall_graffiti_court_graffiti_<seed>_<side>`, 2026-12-29: a graffiti wall's two painted faces are named by visual/PlacePack buildGraffitiStage with a
//  `wall_graffiti_` prefix, so the first pattern hid the wall's plinth and slab and left its two pictures hanging in the gym, the car park and the hall.)

/** No street cage on these courts (indoors there is none; in the car park it would fence the hoop off from its vehicle): its pieces are hidden as they arrive (the mode mounts them after the venue), for the first
 *  ten seconds of frames, then the watch ends. Nothing of the mode's is disposed or edited; with the court gone they show again. */
function leaveOutStreetSet(scene: Scene, holder: TransformNode): void {
  const hidden = new Set<AbstractMesh>();
  let frames = 0;
  const sweep = () => { for (const m of scene.meshes) if (m.isVisible && STREET_SET_OUTDOORS.test(m.name)) { m.isVisible = false; hidden.add(m); } };
  const obs = scene.onBeforeRenderObservable.add(() => { if (frames++ % 20 === 0) sweep(); if (frames > 600) scene.onBeforeRenderObservable.remove(obs); });
  holder.onDisposeObservable.add(() => { scene.onBeforeRenderObservable.remove(obs); for (const m of hidden) if (!m.isDisposed()) m.isVisible = true; });
}

function say(id: string, draws: number, people: number, extra = ''): void {
  console.info(`[FEL-COURT] ${id}: set built, ${draws} draws, ${people} people${extra}`);
}

// ── REC GYM ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
// A community gym: pale walls, blue pads on the wall behind the basket, a blond wood floor with dark lines and the ceiling lights'
// glare on it, a running-track balcony with a rail round two sides, a scoreboard at 0:0, side baskets folded to the wall, pennants,
// a bench of players waiting along the far wall.
export const REC_GYM = { wallBackM: 5, wallFarM: 7, wallNearM: 9, wallFrontM: 12, heightM: 10, balconyY: 4.2, balconyDeepM: 2.4, benchOffM: 4.4 } as const;

export function decorateRecGym(scene: Scene, root: TransformNode): void {
  const f = readFrame(root); if (!f) return;
  const holder = new TransformNode(`${PREFIX}recgym`, scene); holder.parent = root;
  const k = new SetKit(scene, 'recgym'), G = REC_GYM, back = backLine(f);
  const XL = f.x0 - G.wallFarM, XR = f.x1 + G.wallNearM, ZB = back - G.wallBackM, ZF = f.z1 + G.wallFrontM, H = G.heightM;
  const cx = (XL + XR) / 2, cz = (ZB + ZF) / 2, W = XR - XL, D = ZF - ZB;
  const WALL = '#E9E3D3', WALL_LOW = '#CFD3D2', TRIM = '#243B6B', WOOD = '#C39B63', STEEL = '#5B6068';
  // the room
  k.floor([W, D], [cx, -0.03, cz], WOOD);
  k.wall([W, H], [cx, H / 2, ZB], '+z', WALL); k.wall([W, H], [cx, H / 2, ZF], '-z', WALL);
  k.wall([D, H], [XL, H / 2, cz], '+x', WALL); k.wall([D, H], [XR, H / 2, cz], '-x', WALL);
  k.wall([W, D], [cx, H, cz], 'down', '#DCD8CC');
  // a painted lower band on the two walls the cameras see
  k.wall([W, 1.3], [cx, 0.65, ZB + 0.03], '+z', WALL_LOW); k.wall([D, 1.3], [XL + 0.03, 0.65, cz], '+x', WALL_LOW);
  // the pads behind the basket: two blues, a seam between tiles
  for (let i = -5; i < 5; i++) k.box([1.16, 1.9, 0.09], [i * 1.2 + 0.6, 1.05, ZB + 0.08], i % 2 ? '#1F4FB3' : '#1B459E');
  // double doors and their lit sign (a plain green bar: no words)
  k.box([2.2, 2.3, 0.08], [f.x1 + 3.2, 1.15, ZB + 0.06], '#6E4630'); k.box([0.05, 2.3, 0.1], [f.x1 + 3.2, 1.15, ZB + 0.07], '#3A2418');
  k.box([0.7, 0.22, 0.06], [f.x1 + 3.2, 2.62, ZB + 0.08], '#39E07A', { glow: true });
  // the running-track balcony: along the back wall and the far wall, a fascia, a rail on posts, brackets under it
  const by = G.balconyY, bd = G.balconyDeepM;
  k.box([W, 0.3, bd], [cx, by + 0.15, ZB + bd / 2], '#D8D2C2'); k.box([W, 0.55, 0.1], [cx, by + 0.2, ZB + bd], TRIM);
  k.box([bd, 0.3, D], [XL + bd / 2, by + 0.15, cz], '#D8D2C2'); k.box([0.1, 0.55, D], [XL + bd, by + 0.2, cz], TRIM);
  for (const y of [by + 0.85, by + 1.35]) { k.box([W, 0.06, 0.06], [cx, y, ZB + bd], STEEL); k.box([0.06, 0.06, D], [XL + bd, y, cz], STEEL); }
  for (let x = XL + bd; x <= XR; x += 2.4) k.box([0.06, 0.95, 0.06], [x, by + 0.9, ZB + bd], STEEL);
  for (let z = ZB + bd; z <= ZF; z += 2.4) k.box([0.06, 0.95, 0.06], [XL + bd, by + 0.9, z], STEEL);
  for (let x = XL + 3; x <= XR; x += 6) k.box([0.25, 0.9, bd * 0.8], [x, by - 0.45, ZB + bd * 0.4], '#C9C3B3', { rot: [0.5, 0, 0] });
  for (let z = ZB + 3; z <= ZF; z += 6) k.box([bd * 0.8, 0.9, 0.25], [XL + bd * 0.4, by - 0.45, z], '#C9C3B3', { rot: [0, 0, -0.5] });
  // the roof steel and the lights: rows of white panels over the court
  for (let z = ZB + 3; z < ZF; z += 5) k.box([W, 0.35, 0.2], [cx, H - 0.5, z], STEEL);
  for (let x = f.x0 - 2; x <= f.x1 + 2.01; x += (f.x1 - f.x0 + 4) / 4) for (let z = ZB + 5.5; z < ZF - 2; z += 5) {
    k.box([1.5, 0.08, 0.55], [x, H - 0.72, z], '#FFFDF2', { glow: true }); k.box([1.7, 0.16, 0.75], [x, H - 0.62, z], '#8C9098');
  }
  // the scoreboard, above the balcony beside the basket: a dark cabinet, both scores and the clock at zero
  const sx = -6.2, sy = by + 3.3, sz = ZB + 0.12;
  k.box([4.4, 1.9, 0.18], [sx, sy, sz], '#16181D'); k.box([4.56, 2.06, 0.1], [sx, sy, sz - 0.02], '#8C9098');
  const zero = (x: number, y: number, s: number, hex: string) => {   // a seven-segment 0: six bars
    for (const dy of [-s, s]) k.box([s * 0.9, s * 0.2, 0.04], [x, y + dy, sz + 0.1], hex, { glow: true });
    for (const dx of [-s * 0.55, s * 0.55]) for (const dy of [-s * 0.5, s * 0.5]) k.box([s * 0.2, s * 0.8, 0.04], [x + dx, y + dy, sz + 0.1], hex, { glow: true });
  };
  for (const dx of [-1.62, -1.12]) zero(sx + dx, sy - 0.25, 0.34, '#FF4A3D');
  for (const dx of [1.12, 1.62]) zero(sx + dx, sy - 0.25, 0.34, '#FF4A3D');
  for (const dx of [-0.3, 0.3]) zero(sx + dx, sy + 0.45, 0.24, '#FFC23D');
  for (const dy of [0.36, 0.54]) k.box([0.07, 0.07, 0.04], [sx, sy + dy, sz + 0.1], '#FFC23D', { glow: true });
  // pennants on the far wall, over the balcony (plain colours: no words, no marks)
  ['#1F4FB3', '#F2C230', '#F4F1E8', '#B3261E', '#1F4FB3', '#F2C230'].forEach((hex, i) => {
    k.box([0.05, 1.7, 1.15], [XL + 0.05, by + 3.4, f.z0 + 2.5 + i * 2.6], hex); k.box([0.06, 0.12, 1.25], [XL + 0.06, by + 4.3, f.z0 + 2.5 + i * 2.6], '#3A3A3A');
  });
  // two side baskets folded to the far wall under the balcony: a white board, its square, a ring
  for (const z of [f.z0 + 4.5, f.z0 + 12.5]) {
    k.box([0.06, 1.05, 1.8], [XL + 0.5, 3.3, z], '#F4F4F0'); k.box([0.07, 0.45, 0.6], [XL + 0.52, 3.12, z], '#E2552B'); k.box([0.07, 0.36, 0.5], [XL + 0.53, 3.12, z], '#F4F4F0');
    k.box([0.5, 0.08, 0.08], [XL + 0.25, 3.6, z], STEEL); k.cyl([0.46, 0.46], 0.04, [XL + 0.8, 3.02, z], '#E2552B', { tess: 12 });
  }
  // the bench along the far wall, and a cart of balls at its end
  const bx = f.x0 - G.benchOffM, bz0 = Math.max(back + 2.5, 0.8), bz1 = bz0 + 9;
  k.box([0.42, 0.07, bz1 - bz0], [bx, SEAT_TOP_M - 0.035, (bz0 + bz1) / 2], '#A9793F');
  for (let z = bz0 + 0.3; z <= bz1; z += 2.1) k.box([0.36, SEAT_TOP_M - 0.07, 0.07], [bx, (SEAT_TOP_M - 0.07) / 2, z], STEEL);
  k.foot(bx, (bz0 + bz1) / 2, 0.7, bz1 - bz0 + 0.3, 0.3);
  const cz0 = bz1 + 1.4;
  k.box([0.9, 0.05, 0.6], [bx, 0.42, cz0], STEEL); for (const dx of [-0.42, 0.42]) for (const dz of [-0.27, 0.27]) k.box([0.04, 0.85, 0.04], [bx + dx, 0.43, cz0 + dz], STEEL);
  for (let i = 0; i < 6; i++) k.ball(0.24, [bx - 0.28 + (i % 3) * 0.28, 0.57 + Math.floor(i / 3) * 0.2, cz0 + (i % 2 ? 0.12 : -0.12)], '#D9662B');
  k.foot(bx, cz0, 1.1, 0.8, 0.35);

  // the floor: blond boards along the court, dark lines, the ceiling lights' glare
  const gm = repaintCourt(scene, root, '#1B2440', (g, S) => {
    const r = lcg(71); g.fillStyle = WOOD; g.fillRect(0, 0, S, S);
    for (let x = 0; x < S; x += 7) {   // a board every ~11 cm, each its own tone, with butt joints
      const v = Math.round((r() - 0.5) * 14); g.fillStyle = `rgb(${224 + v},${196 + v},${150 + Math.round(v * 0.7)})`; g.fillRect(x, 0, 6, S);
      g.fillStyle = 'rgba(70,45,20,0.14)'; g.fillRect(x + 6, 0, 1, S);
      for (let y = Math.floor(r() * 140); y < S; y += 110 + Math.floor(r() * 90)) g.fillRect(x, y, 6, 1);
    }
  }, (g, S) => {
    for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) {   // glare: a soft bright pool under each row of lights
      const x = S * (0.1 + i * 0.2), y = S * (0.14 + j * 0.24), gr = g.createRadialGradient(x, y, 2, x, y, S * 0.09);
      gr.addColorStop(0, 'rgba(255,252,240,0.2)'); gr.addColorStop(1, 'rgba(255,252,240,0)'); g.fillStyle = gr; g.fillRect(x - S * 0.09, y - S * 0.09, S * 0.18, S * 0.18);
    }
  });
  if (gm) { indoorFloor(scene, holder, gm); gm.roughness = 0.32; }
  leaveOutStreetSet(scene, holder);   // a sealed gym floor: no blacktop grain, a sharper shine

  const tier = (scene.metadata as { felTier?: string } | null)?.felTier;
  const benchSpots: Spot[] = []; for (let z = bz0 + 0.5; z <= bz1 - 0.3; z += tier === 'mobile' ? 1.9 : 1.05) benchSpots.push({ x: bx, z, seated: true });
  // by the doors: two more waiting on their feet (desktop and TV)
  const spots: Spot[] = [...benchSpots, { x: f.x1 + 1.9, z: ZB + 1.6 }, { x: f.x1 + 2.7, z: ZB + 2.1 }, { x: f.x1 + 4.4, z: ZB + 1.4 }];
  const draws = k.build(holder, { roughness: 0.7, env: 0.3 });
  const people = mountPeople(scene, holder, 'recgym', spots);
  say('recgym', draws + people.draws, people.seats.length);
}

// ── LOT COURT ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
// A court painted on a car park in daylight: blacktop to the edge of the lot, parking bays, palms against a blue sky, low shop
// fronts, parked cars, a pop-up tent, people round the lines — and the hoop on a rig off the back of a parked vehicle.
// THE VEHICLE IS AN ORIGINAL DESIGN (owner rule): a flat-nosed shuttle in teal over cream with a coral band, a striped awning down
// one side and a steel rig off its tail that carries the hoop. No real vehicle's shape, colours, name or marks.
export const LOT_VEHICLE = { widthM: 2.5, lengthM: 7.2, floorM: 0.55, roofM: RIM_HEIGHT_M, rearGapM: 1.5 } as const;   // the roof line is level with the rim (the one number, core/courtDims.ts)

export function decorateLot(scene: Scene, root: TransformNode): void {
  const f = readFrame(root); if (!f) return;
  const holder = new TransformNode(`${PREFIX}lot`, scene); holder.parent = root;
  const k = new SetKit(scene, 'lot'), back = backLine(f), r = lcg(19);
  const skin = lotVehicleSkin(feel('court.lotPartnerSkin', COURT_LOT_PARTNER_SKIN) >= 0.5);
  const TAR = '#5C5F64', STEEL = '#6A6E75', GY = -0.04;
  // blacktop is rough: a computer's floor mirror (scene/GlossyFloor, look.glossyCourtOnes) is not laid on it, or the court is a wet blue
  // looking-glass in a dry lot. The mark goes with the set.
  const tarmac = root.getChildMeshes(false).find((m) => m.name === 'venue_ground');
  if (tarmac) { tarmac.metadata = { ...(tarmac.metadata as object | null ?? {}), [MATTE_FLOOR_KEY]: true }; holder.onDisposeObservable.add(() => { if (!tarmac.isDisposed() && tarmac.metadata) delete (tarmac.metadata as Record<string, unknown>)[MATTE_FLOOR_KEY]; }); }
  // the lot: blacktop to the horizon, bays painted behind the court and down the far side
  k.floor([260, 260], [0, GY, 0], TAR);
  for (let i = -7; i <= 7; i++) { if (Math.abs(i) < 2) continue; k.box([0.12, 0.012, 5], [i * 2.7, GY + 0.01, back - 16], '#D9D9D2'); }
  for (let i = 0; i < 9; i++) k.box([5, 0.012, 0.12], [f.x0 - 15.5, GY + 0.01, f.z0 - 2 + i * 2.7], '#D9D9D2');
  k.box([44, 0.012, 0.12], [0, GY + 0.01, back - 13.5], '#E2B93B'); k.box([0.12, 0.012, 30], [f.x0 - 13, GY + 0.01, f.z0 + 9], '#E2B93B');

  // THE VEHICLE, tail to the court, the hoop on the rig off its tail
  const V = LOT_VEHICLE, zr = f.hoopZ - V.rearGapM, zc = zr - V.lengthM / 2, hw = V.widthM / 2, y0 = V.floorM, y1 = V.roofM;
  const DARK = '#22262B', GLASS = '#1B2B38';
  k.box([V.widthM, 0.75, V.lengthM], [0, y0 + 0.375, zc], skin.lower);                                   // the lower body
  k.box([V.widthM + 0.04, 0.16, V.lengthM + 0.04], [0, y0 + 0.83, zc], skin.stripe);                     // the band
  k.box([V.widthM, y1 - y0 - 0.91, V.lengthM], [0, (y0 + 0.91 + y1) / 2, zc], skin.body);                // the upper body
  k.box([V.widthM - 0.3, 0.16, V.lengthM - 0.5], [0, y1 + 0.08, zc], skin.lower);                        // the roof cap
  for (const s of [-1, 1]) {   // the windows down each side, the wheel arches, the wheels
    for (let i = 0; i < 5; i++) k.box([0.05, 0.62, 1.05], [s * (hw + 0.005), 2.25, zr - 0.95 - i * 1.3], GLASS);
    for (const wz of [zr - 1.5, zr - V.lengthM + 1.3]) {
      k.cyl([0.96, 0.96], 0.3, [s * (hw - 0.12), 0.48, wz], '#1A1A1C', { rot: [0, 0, Math.PI / 2], tess: 14 });
      k.cyl([0.5, 0.5], 0.32, [s * (hw - 0.11), 0.48, wz], skin.lower, { rot: [0, 0, Math.PI / 2], tess: 10 });
      k.box([0.06, 0.2, 1.3], [s * (hw + 0.01), 1.02, wz], DARK);
    }
  }
  k.box([V.widthM - 0.5, 1.0, 0.05], [0, 2.25, zr - V.lengthM - 0.01], GLASS);                           // the windscreen (the far end)
  k.box([1.9, 1.75, 0.05], [0, 1.75, zr + 0.01], skin.body); k.box([0.04, 1.75, 0.06], [0, 1.75, zr + 0.02], DARK);   // the tail doors
  for (const s of [-1, 1]) { k.box([0.7, 0.5, 0.05], [s * 0.5, 2.25, zr + 0.03], GLASS); k.box([0.16, 0.34, 0.05], [s * 1.08, 1.2, zr + 0.03], '#FF3B30', { glow: true }); }
  k.box([V.widthM + 0.1, 0.22, 0.22], [0, y0 + 0.05, zr + 0.08], DARK);                                   // the bumper
  for (const s of [-1, 1]) k.box([0.06, 0.06, V.lengthM - 0.8], [s * (hw - 0.35), y1 + 0.34, zc], STEEL); // the roof rack
  for (let i = 0; i < 4; i++) k.box([V.widthM - 0.6, 0.05, 0.05], [0, y1 + 0.34, zr - 0.7 - i * 1.9], STEEL);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.box([0.05, 0.2, 0.05], [s * (hw - 0.35), y1 + 0.24, zr - 0.7 - i * 1.9], STEEL);
  k.box([0.9, 0.5, 0.6], [0.5, y1 + 0.62, zr - 1.4], DARK); k.box([0.9, 0.5, 0.6], [-0.5, y1 + 0.62, zr - 1.4], DARK);   // two loudspeakers on the rack
  // the awning down the far (−x) side: stripes on two poles
  for (let i = 0; i < 6; i++) k.box([2.2, 0.05, 0.62], [-hw - 1.05, 2.72, zr - 1.3 - i * 0.62], i % 2 ? skin.stripe : skin.lower, { rot: [0, 0, 0.16] });
  for (const z of [zr - 1.1, zr - 4.6]) k.cyl([0.05, 0.05], 2.5, [-hw - 2.1, 1.25, z], STEEL);
  // THE RIG: a steel tower off the tail round the hoop's post, two beams back to the roof and the chassis, braces
  const tz = f.hoopZ - 0.5, th = 0.3;
  for (const sx of [-th, th]) for (const dz of [-th, th]) k.box([0.07, 3.1, 0.07], [sx, 2.15, tz + dz], STEEL);
  for (const y of [0.7, 1.6, 2.5, 3.4]) { for (const dz of [-th, th]) k.box([2 * th, 0.06, 0.06], [0, y, tz + dz], STEEL); for (const sx of [-th, th]) k.box([0.06, 0.06, 2 * th], [sx, y, tz], STEEL); }
  for (const sx of [-th, th]) {
    const len = tz - th - zr;
    k.box([0.08, 0.08, len], [sx, 3.3, zr + len / 2], STEEL); k.box([0.08, 0.08, len], [sx, 0.75, zr + len / 2], STEEL);
    k.box([0.06, 0.06, Math.hypot(len, 2.5)], [sx, 2.03, zr + len / 2], STEEL, { rot: [Math.atan2(2.5, len), 0, 0] });
  }
  k.box([1.0, 0.1, 0.5], [0, 0.6, tz], skin.stripe);                                                      // the rig's painted foot plate
  k.foot(0, zc, V.widthM + 0.5, V.lengthM + 0.5, 0.55, GY); k.foot(-hw - 1.1, zr - 2.9, 2.4, 4, 0.22, GY); k.foot(0, tz, 1.1, 1.1, 0.4);

  // palms: a leaning trunk and a crown of drooping fronds
  const palm = (x: number, z: number, h: number) => {
    const lean = (r() - 0.5) * 0.16, tx = x + Math.sin(lean) * h * 0.5;
    k.cyl([0.22, 0.4], h, [tx, h / 2 + GY, z], '#7A6248', { rot: [0, 0, -lean], tess: 7 });
    const hx = x + Math.sin(lean) * h, n = 9;
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + r(); k.box([3.4, 0.05, 0.55], [hx + Math.cos(a) * 1.5, h - 0.35 + GY, z + Math.sin(a) * 1.5], i % 2 ? '#3F7D3A' : '#4E9444', { rot: [0, -a, -0.42] }); }
    k.ball(0.7, [hx, h - 0.1 + GY, z], '#5B4A32'); k.foot(tx - Math.sin(lean) * h * 0.5, z, 0.7, 0.7, 0.45, GY);
  };
  ([[f.x0 - 12, f.z0 + 1, 9.5], [f.x0 - 14.5, f.z0 + 9, 11], [f.x0 - 12.5, f.z0 + 17, 9], [-11, back - 12, 10.5], [-4, back - 20, 12], [7, back - 13, 10],
    [15, back - 19, 11.5], [f.x1 + 13, back - 4, 9.5], [f.x1 + 15, f.z0 + 9, 10.5], [-22, back - 21, 12.5]] as const).forEach(([x, z, h]) => palm(x, z, h));
  // shop fronts along the back of the lot and down the far side: stucco boxes, a band of dark glass, an awning each (no signs)
  const STUCCO = ['#E8D9C0', '#D9C2A0', '#C9D6D9', '#E3B7A0', '#EDE6D6', '#BFD1C4'], AWN = ['#B3261E', '#1F4FB3', '#2E7D32', '#E2B93B'];
  let bxx = -46;
  for (let i = 0; bxx < 46; i++) {
    const w = 9 + r() * 7, h = 5 + r() * 4.5, z = back - 34 - r() * 3;
    k.box([w, h, 9], [bxx + w / 2, h / 2 + GY, z], STUCCO[i % STUCCO.length]); k.box([w * 0.8, 1.5, 0.1], [bxx + w / 2, 1.6, z + 4.52], GLASS);
    k.box([w * 0.86, 0.12, 1.3], [bxx + w / 2, 2.75, z + 5.05], AWN[i % AWN.length], { rot: [0.3, 0, 0] });
    bxx += w + 0.4;
  }
  let bzz = back - 26;
  for (let i = 0; bzz < f.z1 + 14; i++) {
    const d = 9 + r() * 7, h = 5 + r() * 4, x = f.x0 - 34 - r() * 3;
    k.box([9, h, d], [x, h / 2 + GY, bzz + d / 2], STUCCO[(i + 3) % STUCCO.length]); k.box([0.1, 1.5, d * 0.8], [x + 4.52, 1.6, bzz + d / 2], GLASS);
    k.box([1.3, 0.12, d * 0.86], [x + 5.05, 2.75, bzz + d / 2], AWN[(i + 1) % AWN.length], { rot: [0, 0, 0.3] });
    bzz += d + 0.4;
  }
  // parked cars in the bays down the far side and behind the court
  const car = (x: number, z: number, yaw: number, hex: string) => {
    const c = Math.cos(yaw), s = Math.sin(yaw), at = (dx: number, dz: number): [number, number] => [x + dx * c + dz * s, z - dx * s + dz * c];
    k.box([1.8, 0.6, 4.3], [x, 0.62, z], hex, { rot: [0, yaw, 0] }); const [cx2, cz2] = at(0, -0.2); k.box([1.6, 0.52, 2.2], [cx2, 1.16, cz2], GLASS, { rot: [0, yaw, 0] });
    for (const dx of [-0.86, 0.86]) for (const dz of [-1.4, 1.4]) { const [wx, wz] = at(dx, dz); k.cyl([0.64, 0.64], 0.22, [wx, 0.3, wz], '#1A1A1C', { rot: [0, yaw, Math.PI / 2], tess: 10 }); }
    k.foot(x, z, Math.abs(c) * 2.1 + Math.abs(s) * 4.6, Math.abs(s) * 2.1 + Math.abs(c) * 4.6, 0.5, GY);
  };
  car(f.x0 - 15.5, f.z0 + 2.1, Math.PI / 2, '#D8DADC'); car(f.x0 - 15.5, f.z0 + 7.5, Math.PI / 2, '#B3261E'); car(f.x0 - 15.5, f.z0 + 15.6, Math.PI / 2, '#2B4A8F');
  car(-12.2, back - 16, 0, '#EDE6D6'); car(9.5, back - 16, 0, '#3B3F45'); car(14.9, back - 16, 0, '#E2B93B');
  // lot lamps (unlit by day), a pop-up tent and its table, cones at the corners of the court
  for (const [x, z] of [[f.x0 - 9.5, back - 9], [f.x1 + 10, back - 9], [f.x0 - 9.5, f.z0 + 21]] as const) {
    k.cyl([0.14, 0.2], 9, [x, 4.5, z], STEEL); k.box([2.2, 0.1, 0.14], [x, 9, z], STEEL); k.box([0.7, 0.14, 0.34], [x - 1.0, 8.95, z], '#C9CDD2'); k.box([0.7, 0.14, 0.34], [x + 1.0, 8.95, z], '#C9CDD2'); k.foot(x, z, 0.5, 0.5, 0.45, GY);
  }
  const tx0 = f.x0 - 7.6, tz0 = f.z0 + 13.5;
  for (const dx of [-1.5, 1.5]) for (const dz of [-1.5, 1.5]) k.cyl([0.05, 0.05], 2.5, [tx0 + dx, 1.25, tz0 + dz], '#DADDE0');
  k.box([3.3, 0.08, 3.3], [tx0, 2.52, tz0], '#F4F1E8'); k.cyl([0.2, 3.3 * 1.2], 0.8, [tx0, 2.96, tz0], '#F4F1E8', { tess: 4, rot: [0, Math.PI / 4, 0] });
  k.box([1.8, 0.05, 0.7], [tx0, 0.75, tz0 - 0.4], '#C9CDD2'); for (const dx of [-0.8, 0.8]) k.box([0.04, 0.75, 0.6], [tx0 + dx, 0.375, tz0 - 0.4], STEEL);
  k.box([0.6, 0.4, 0.4], [tx0 + 0.3, 0.98, tz0 - 0.4], '#2B6CB3'); k.foot(tx0, tz0, 3.6, 3.6, 0.3, GY);
  for (const [x, z] of [[f.x0 - 0.9, f.z0 - 0.5], [f.x1 + 0.9, f.z0 - 0.5], [f.x0 - 0.9, f.z0 + 9], [f.x1 + 0.9, f.z0 + 9]] as const) { k.cyl([0.05, 0.3], 0.5, [x, 0.25 + GY, z], '#FF7A1A', { tess: 8 }); k.box([0.4, 0.03, 0.4], [x, 0.015 + GY, z], '#FF7A1A'); }
  if (skin.partner && skin.name) mountVehicleName(scene, holder, skin.name, skin.lower, zc, hw);

  // the court: blacktop with painted lines
  const gm = repaintCourt(scene, root, '#F1F3F0', (g, S) => {
    const q = lcg(5); g.fillStyle = '#54575D'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 9000; i++) { const v = 70 + Math.floor(q() * 44); g.fillStyle = `rgba(${v},${v},${v + 3},0.5)`; g.fillRect(q() * S, q() * S, 1 + q() * 2, 1 + q() * 2); }
    for (let i = 0; i < 26; i++) { const x = q() * S, y = q() * S, rad = S * (0.04 + q() * 0.1), gr = g.createRadialGradient(x, y, 1, x, y, rad); gr.addColorStop(0, q() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.1)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
    g.strokeStyle = 'rgba(20,20,22,0.5)'; g.lineWidth = 1.5;
    for (let i = 0; i < 6; i++) { let x = q() * S, y = q() * S; g.beginPath(); g.moveTo(x, y); for (let n = 0; n < 8; n++) { x += (q() - 0.5) * 70; y += (q() - 0.3) * 60; g.lineTo(x, y); } g.stroke(); }
  });
  if (gm) gm.roughness = 0.92;
  leaveOutStreetSet(scene, holder);   // the fence would stand between the hoop and the vehicle it hangs from; the lot has its own lamps

  const spots = ringSpots(f, { off: 2.6, rows: 2, gap: 1.25, nearMaxZ: back + 3.2 }).filter((s) => !(Math.abs(s.x) < hw + 2.6 && s.z < f.hoopZ));
  const draws = k.build(holder, { roughness: 0.88, env: 0.35 });
  const people = mountPeople(scene, holder, 'lot', spots);
  say('lot', draws + people.draws, people.seats.length, skin.partner ? ', partner skin ON' : ', original vehicle');
}

/** The partner's name in plain lettering on both sides of the vehicle (only with the switch on and the slot filled): one small texture, one draw. */
function mountVehicleName(scene: Scene, holder: TransformNode, name: string, hex: string, zc: number, hw: number): void {
  try {
    const tex = new DynamicTexture(`${PREFIX}lot_name`, { width: 512, height: 64 }, scene, true);
    const g = tex.getContext() as G2; g.clearRect(0, 0, 512, 64); g.fillStyle = hex; g.font = '900 44px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(name.toUpperCase(), 256, 34, 496); tex.update(false); tex.hasAlpha = true;
    const mat = new StandardMaterial(`${PREFIX}lot_name_m`, scene); mat.diffuseTexture = tex; mat.useAlphaFromDiffuseTexture = true; mat.emissiveColor = Color3.White(); mat.diffuseColor = Color3.Black(); mat.specularColor = Color3.Black(); mat.disableLighting = true;
    const quads = [-1, 1].map((s) => { const p = MeshBuilder.CreatePlane('n', { width: 4.2, height: 0.52 }, scene); p.position.set(s * (hw + 0.03), 1.62, zc); p.rotation.y = s > 0 ? -Math.PI / 2 : Math.PI / 2; return p; });
    const m = Mesh.MergeMeshes(quads, true, true);
    if (m) { m.name = `${PREFIX}lot_name`; m.material = mat; m.parent = holder; m.isPickable = false; }
    holder.onDisposeObservable.add(() => { mat.dispose(); tex.dispose(); });
  } catch { /* a canvas-less runtime: the colours alone */ }
}

// ── NIGHT RUN ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
// A night event in a dark hall: green and purple tubes on black walls, a lit truss over the court, light boxes with abstract marks
// (invented: bars, a diamond, a chevron — no words and nobody's logo), speaker stacks, a glossy dark floor edged in light, and a crowd
// packed to the lines holding lit phones up.
export const NIGHT_RUN = { wallBackM: 6, wallFarM: 6.5, wallNearM: 8, wallFrontM: 12, heightM: 8.5, crowdOffM: 1.15 } as const;
export const NEON = { green: '#3DFF8E', purple: '#B45CFF' } as const;

export function decorateNightRun(scene: Scene, root: TransformNode): void {
  const f = readFrame(root); if (!f) return;
  const holder = new TransformNode(`${PREFIX}nightrun`, scene); holder.parent = root;
  const k = new SetKit(scene, 'nightrun'), G = NIGHT_RUN, back = backLine(f);
  const XL = f.x0 - G.wallFarM, XR = f.x1 + G.wallNearM, ZB = back - G.wallBackM, ZF = f.z1 + G.wallFrontM, H = G.heightM;
  const cx = (XL + XR) / 2, cz = (ZB + ZF) / 2, W = XR - XL, D = ZF - ZB;
  const WALL = '#1A1B25', BLACK = '#101116', TRUSS = '#2C2E38', glow = { glow: true } as const;
  k.floor([W, D], [cx, -0.03, cz], '#1A1C29');
  k.wall([W, H], [cx, H / 2, ZB], '+z', WALL); k.wall([W, H], [cx, H / 2, ZF], '-z', WALL);
  k.wall([D, H], [XL, H / 2, cz], '+x', WALL); k.wall([D, H], [XR, H / 2, cz], '-x', WALL);
  k.wall([W, D], [cx, H, cz], 'down', BLACK);
  // the tubes: two long runs on the back wall, uprights down the far wall, a run round the top of the room
  k.box([W - 1.5, 0.12, 0.1], [cx, 3.6, ZB + 0.08], NEON.green, glow); k.box([W - 1.5, 0.12, 0.1], [cx, 6.3, ZB + 0.08], NEON.purple, glow);
  for (let i = 0, z = ZB + 2.2; z < ZF - 1; z += 3.1, i++) k.box([0.1, 4.6, 0.12], [XL + 0.08, 3.4, z], i % 2 ? NEON.green : NEON.purple, glow);
  k.box([0.1, 0.12, D - 1.5], [XL + 0.08, H - 0.9, cz], NEON.purple, glow); k.box([0.1, 0.12, D - 1.5], [XR - 0.08, H - 0.9, cz], NEON.green, glow);
  // light boxes on the back wall, either side of the board: dim panels with invented abstract marks
  const panel = (x: number, hex: string, mark: (px: number, py: number, pz: number) => void) => { k.box([3.0, 1.6, 0.14], [x, 4.95, ZB + 0.1], hex, glow); k.box([3.16, 1.76, 0.1], [x, 4.95, ZB + 0.07], BLACK); mark(x, 4.95, ZB + 0.2); };
  panel(-7.4, '#2A1244', (px, py, pz) => { k.box([0.78, 0.78, 0.04], [px, py, pz], NEON.green, { glow: true, rot: [0, 0, Math.PI / 4] }); k.box([0.4, 0.4, 0.05], [px, py, pz + 0.01], '#2A1244', { glow: true, rot: [0, 0, Math.PI / 4] }); });
  panel(-3.9, '#0E2B1C', (px, py, pz) => { for (let i = -2; i <= 2; i++) k.box([0.16, 0.5 + (2 - Math.abs(i)) * 0.22, 0.04], [px + i * 0.34, py, pz], '#F2F4FF', glow); });
  panel(3.9, '#16181F', (px, py, pz) => { for (const s of [-1, 1]) k.box([0.9, 0.16, 0.04], [px + s * 0.3, py, pz], NEON.purple, { glow: true, rot: [0, 0, s * 0.7] }); });
  panel(7.4, '#2A1244', (px, py, pz) => { for (let i = 0; i < 3; i++) k.box([1.9 - i * 0.5, 0.14, 0.04], [px, py - 0.36 + i * 0.36, pz], NEON.green, glow); });
  // cloth banners down the far wall: dark purple with one green band (lit by the room, not self-lit)
  for (let z = ZB + 3.75; z < ZF - 2; z += 6.2) { k.box([0.05, 4.2, 1.5], [XL + 0.14, 4.6, z], '#2E1A52'); k.box([0.06, 0.5, 1.5], [XL + 0.15, 5.6, z], '#1E7A4C'); }
  // the truss over the court and its lamps (the floodlight the court is lit by)
  const tx0 = f.x0 - 1, tx1 = f.x1 + 1, tz0 = Math.max(f.z0, back) - 0.5, tz1 = Math.min(f.z1, back + 17) + 0.5, ty = H - 1.3;
  for (const z of [tz0, tz1]) k.box([tx1 - tx0, 0.3, 0.3], [(tx0 + tx1) / 2, ty, z], TRUSS);
  for (const x of [tx0, tx1]) k.box([0.3, 0.3, tz1 - tz0], [x, ty, (tz0 + tz1) / 2], TRUSS);
  for (const x of [tx0, tx1]) for (const z of [tz0, tz1]) k.box([0.08, H - ty, 0.08], [x, (H + ty) / 2, z], TRUSS);
  for (let i = 0; i < 6; i++) { const z = tz0 + 1.2 + i * ((tz1 - tz0 - 2.4) / 5); for (const x of [tx0, tx1]) { k.box([0.34, 0.4, 0.34], [x, ty - 0.35, z], BLACK); k.box([0.26, 0.05, 0.26], [x, ty - 0.57, z], '#EFE6FF', glow); } }
  k.box([tx1 - tx0 - 0.4, 0.06, 0.08], [(tx0 + tx1) / 2, ty - 0.2, tz0], NEON.purple, glow); k.box([tx1 - tx0 - 0.4, 0.06, 0.08], [(tx0 + tx1) / 2, ty - 0.2, tz1], NEON.green, glow);
  // the court's edge in light: green down the sidelines, purple along the baseline
  for (const x of [f.x0 - 0.1, f.x1 + 0.1]) k.box([0.1, 0.03, f.z1 - f.z0], [x, 0.012, (f.z0 + f.z1) / 2], NEON.green, glow);
  k.box([f.x1 - f.x0 + 0.3, 0.03, 0.1], [0, 0.012, f.z0 - 0.1], NEON.purple, glow);
  // speaker stacks in the two back corners and a booth beside the far one
  for (const x of [XL + 1.4, XR - 1.6]) { for (let i = 0; i < 3; i++) k.box([1.2, 1.05, 0.9], [x, 0.53 + i * 1.07, ZB + 0.9], i === 2 ? '#1B1C24' : '#14151B'); k.box([0.9, 0.04, 0.05], [x, 2.2, ZB + 1.37], NEON.green, glow); k.foot(x, ZB + 0.9, 1.6, 1.3, 0.5); }
  k.box([2.6, 1.05, 0.9], [XL + 4.2, 0.53, ZB + 1.0], '#16171E'); k.box([2.4, 0.05, 0.05], [XL + 4.2, 0.85, ZB + 1.47], NEON.purple, glow); k.foot(XL + 4.2, ZB + 1.0, 3, 1.3, 0.45);

  // the floor: glossy and dark, pale lines, the tubes' colours lying on it along the edges
  const gm = repaintCourt(scene, root, '#E4FFF0', (g, S) => {
    const q = lcg(29); g.fillStyle = '#2A2F45'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 30; i++) { const x = q() * S, y = q() * S, rad = S * (0.05 + q() * 0.12), gr = g.createRadialGradient(x, y, 1, x, y, rad); gr.addColorStop(0, q() < 0.5 ? 'rgba(120,130,190,0.07)' : 'rgba(0,0,0,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
  }, (g, S) => {
    const edge = (x0: number, y0: number, x1: number, y1: number, c: string) => { const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, c); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, S, S); };
    edge(0, 0, S * 0.16, 0, 'rgba(61,255,142,0.2)'); edge(S, 0, S * 0.84, 0, 'rgba(61,255,142,0.2)');
    edge(0, 0, 0, S * 0.14, 'rgba(180,92,255,0.22)'); edge(0, S, 0, S * 0.86, 'rgba(180,92,255,0.22)');
  });
  if (gm) { indoorFloor(scene, holder, gm); gm.roughness = 0.24; }
  leaveOutStreetSet(scene, holder);

  const spots = ringSpots(f, { off: G.crowdOffM, rows: 3, gap: 0.82, nearMaxZ: back + 5 });
  const draws = k.build(holder, { roughness: 0.6, env: 0.15 });
  const people = mountPeople(scene, holder, 'nightrun', spots);
  const lights = feel('court.phoneLights', COURT_PHONE_LIGHTS) >= 0.5 ? mountPhoneLights(scene, holder, people.seats) : 0;
  say('nightrun', draws + people.draws + (lights ? 1 : 0), people.seats.length, `, ${lights} phones lit`);
}

/** The lit phones over the crowd: one small sphere, thin-instanced (one draw), each on its own slow wave (phoneLightLevel). */
function mountPhoneLights(scene: Scene, holder: TransformNode, seats: readonly Seat[]): number {
  const held = seats.filter((_, i) => rand01(61, i + 1) < PHONE_LIGHT.share);
  if (!held.length) return 0;
  const mesh = MeshBuilder.CreateSphere(`${PREFIX}nightrun_phones`, { diameter: PHONE_LIGHT.sizeM, segments: 4 }, scene);
  const mat = new StandardMaterial(`${PREFIX}nightrun_phones_m`, scene);
  mat.diffuseColor = Color3.Black(); mat.specularColor = Color3.Black(); mat.emissiveColor = Color3.White(); mat.disableLighting = true;
  mesh.material = mat; mesh.parent = holder; mesh.isPickable = false; mesh.applyFog = false;
  const n = held.length, mats = new Float32Array(16 * n), cols = new Float32Array(4 * n), phase = held.map((_, i) => rand01(67, i + 1));
  held.forEach((s, i) => {
    const toX = FOCUS.x - s.pos[0], toZ = FOCUS.z - s.pos[2], l = Math.hypot(toX, toZ) || 1;
    Matrix.Translation(s.pos[0] + (toX / l) * 0.28 + (rand01(71, i + 1) - 0.5) * 0.3, PHONE_LIGHT.upM + rand01(73, i + 1) * 0.22, s.pos[2] + (toZ / l) * 0.28).copyToArray(mats, i * 16);
  });
  const paint = (t: number, reduced: boolean) => { for (let i = 0; i < n; i++) { const v = phoneLightLevel(t, phase[i], reduced); cols[i * 4] = 0.93 * v; cols[i * 4 + 1] = 0.96 * v; cols[i * 4 + 2] = v; cols[i * 4 + 3] = 1; } };
  paint(0, true);
  mesh.thinInstanceSetBuffer('matrix', mats, 16, true);
  mesh.thinInstanceSetBuffer('color', cols, 4, false);
  let t = 0, since = 0;
  const obs = scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(0.1, scene.getEngine().getDeltaTime() / 1000); t += dt; since += dt;
    if (since < 0.2) return;   // five updates a second of a slow wave: nothing a frame
    since = 0;
    const reduced = motionPolicy().reduced;
    paint(t, reduced); mesh.thinInstanceBufferUpdated('color');
  });
  holder.onDisposeObservable.add(() => { scene.onBeforeRenderObservable.remove(obs); mat.dispose(); });
  return n;
}
