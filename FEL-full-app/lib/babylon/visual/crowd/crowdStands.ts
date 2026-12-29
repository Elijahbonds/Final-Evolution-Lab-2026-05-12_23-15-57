// crowdStands — a venue's crowd, mounted: real fans near, cards far, one director, reactions (w3-crowds, A9.9).
//
// `mountCrowd(scene, venue)` returns at once and builds in the background (the bake loads five bodies). It lays the seats
// (crowdLayout), splits them by the device's tier into baked-animation fans and cards, and drives both from one
// CrowdDirector. Each block of fans (one stand × one body) is ONE draw: a clone of the body's mesh sharing its geometry,
// with a thin instance per fan carrying its matrix and its four VAT numbers. A reaction rewrites only the fans whose clip
// changed, and only their four numbers.
//
// What the crowd stays out of, on purpose (each costs a pass over hundreds of skinned vertices for nothing):
//   · the shadow map — the rig adds every new mesh it can; a crowd in a stand throws a shadow onto the stand behind it,
//     unseen at this distance, and a skinned caster can never be cached (ShadowCache);
//   · the ink hull (autoInk inks any mesh with a skeleton) — a second draw of every fan for a contour under a pixel wide;
//   · the glow layer's occluders and the glossy floor's mirror (both take any mesh with a skeleton) — the stands are not
//     what a lamp's halo hides behind, and a floor's reflection never reaches the stands.
// These are undone from here, on the crowd's own meshes, rather than taught to the shared scene modules.
//
// Phones get cards only (crowdLayout.CROWD_TIER) from a painted atlas: no crowd GLB, no float texture, five draws.
// The governor's 'still' level (PerfGovernor) stops the crowd's clock: every fan holds its pose, cards stop bobbing.

import { BoundingInfo, Color3, Matrix, Mesh, MeshBuilder, PBRMaterial, Quaternion, Vector3 } from '@babylonjs/core';
import type { AbstractMesh, Observer, Scene } from '@babylonjs/core';
import { registerPerfTarget } from '../../core/perfGuard';
import type { PerfLevel } from '../../core/PerfGovernor';
import { crowdBake, type CrowdBake, type CrowdBody } from './crowdBake';
import { fanBody, frontRowOf } from './crowdFront';
import { CARD_H, CARD_POSES, CARD_W, cardMaterial, cardQuad, paintAtlas, snapshotAtlas, type CardAtlas, type CardPose } from './crowdCards';
import { SEAT_TOP_M } from './crowdClips';
import { layoutSeats, splitSeats, crowdTierOf, rand01, type CrowdVenue, type Seat, type CrowdTierName } from './crowdLayout';
import { feel } from '../../../feel-panel/feel';
import { sceneOneLook } from '../../scene/oneLook';
import { CARD_CLOTHES, crowdShadeOne } from '../oneLookCrowd';
import { lookFeatureOn } from '../../scene/graphicsSetting';
import { CrowdDirector, type ClipChange, type ReactionKind } from './crowdReact';
import { frontStepSeconds } from './crowdFrontClips';
import { frontSetStepSeconds } from './crowdFrontSet';
import { loopOffset, startOffset, type ClipRange, type CrowdClipName } from './crowdVat';

export interface CrowdOptions {
  /** 'mobile' | 'desktop' | 'high' (scene.metadata.felTier when omitted). */
  tier?: string;
  seed?: number;
  /** Scales the tier's fan and card counts (a venue that wants fewer). */
  scale?: number;
  /** Read at each reaction: reduced motion keeps reactions small (motionPolicy().reduced). */
  reduced?: () => boolean;
  /** Frames the scene draws before the crowd starts building (DEFER_FRAMES). 0 builds at once (tests). */
  deferFrames?: number;
  /** lane/watchers (art.courtWatchers): a crowd its caller lays seat by seat (the 1v1 and 3v3 sideline watchers) — these seats
   *  instead of the venue's stands (crowdLayout.layoutSeats). Absent: the venue's stands, exactly as before. */
  seats?: readonly Seat[];
  /** lane/watchers: bake at most this many of the crowd's bodies (a handful of watchers loads only the bodies they wear; the bake is
   *  the scene's, so the first crowd to ask sets it). Absent: all of them, as before. */
  bodies?: number;
  /** lane/city-c8 (city.lifeNpcs): clone each block's body with its VAT manager detached. Mesh.clone deep-copies the manager, and
   *  the copy's RawTexture.clone allocates a fresh float texture it then drops for the shared one: ~0.17 MB of GPU memory per block
   *  that nothing frees (measured on the phone rig: +0.34 MB at the courts). The block wears the body's own manager either way.
   *  Absent: as before. lane/perf-carry: every other caller now passes `crowdShareVatOn()` (knob crowd.shareVat, below). */
  shareVat?: boolean;
}

/** The crowd starts building this many rendered frames after it is mounted (well after the mode's load has returned). */
export const DEFER_FRAMES = 20;

/**
 * Every mesh the crowd makes is named under this prefix. The '__' is the rig's own "not scenery" mark: LightRig skips a '__'
 * mesh when it registers shadow casters (as the kart's merged parts do), so no fan, card or bench is ever a caster — not even for
 * the frames before the quarantine below would take it out — and the phone's shadow cache never has the crowd in its ledger.
 * (Recorded so it is not re-diagnosed: a 3-Point phone frame of 195 draws, first read as the crowd thrashing the cache, is the
 * cache's re-bake frame after the capture rig turns shadows back on — the build without the crowd measures 191 on the same frame
 * and 127 after it; with the crowd, 131.)
 */
export const CROWD_MESH = '__crowd_';

/** Resolves after the scene has rendered `n` more frames (or the scene is disposed). */
export function afterFrames(scene: Scene, n: number): Promise<void> {
  return new Promise((resolve) => {
    let left = n;
    const obs = scene.onAfterRenderObservable.add(() => { if (--left <= 0) { scene.onAfterRenderObservable.remove(obs); resolve(); } });
    scene.onDisposeObservable.addOnce(() => { scene.onAfterRenderObservable.remove(obs); resolve(); });
  });
}

export interface CrowdHandle {
  readonly tier: CrowdTierName;
  /** Seats laid, and how many are real fans / cards (known at once; the meshes land when the bake is done). */
  readonly seats: number;
  readonly fans: number;
  readonly cards: number;
  /** Resolves when the meshes are in the scene (false: the crowd could not be built, the cards stand alone or nothing does). */
  readonly ready: Promise<boolean>;
  react(kind: ReactionKind, strength?: number): void;
  /** quality pass 13 (city.peopleReact): ONE seat's fan reacts (a city person's wave or cheer); `seat` indexes `opts.seats`. A card
   *  or a seat with no fan: nothing. */
  reactSeat(seat: number, kind: ReactionKind, strength?: number): void;
  /** quality pass 13: turn one seat's fan to `yaw` and shift it (dx, dz) metres from its seat; null puts it back as laid. Rewrites
   *  that fan's instance matrix only (the block's buffer is set again: a few people, a few times a second at most). */
  poseSeat(seat: number, pose: { yaw: number; dx?: number; dz?: number } | null): void;
  /** The meshes the crowd draws (for tests and the probes). */
  meshes(): AbstractMesh[];
  /** The director (tests read who plays what). */
  readonly director: CrowdDirector;
  dispose(): void;
}

interface FanBlock { mesh: Mesh; settings: Float32Array; index: Map<number, number>; dirty: boolean; mats: Float32Array; w0: Matrix; w0inv: Matrix }   // quality pass 13: mats, w0, w0inv (poseSeat)

const ZERO = new Float32Array(16);
const CARD_POSE_OF: Record<CrowdClipName, CardPose> = {
  sit_idle: 0, sit_clap: 0, sit_groan: 0, sit_cheer: 1, rise: 2, sit_down: 0,
  stand_idle: 2, stand_clap: 2, stand_groan: 2, stand_cheer: 3,
};

// ── LOOK PASS B3, part 2 (look-venues, 2026-11-24): crowd.varietyV2 ──────────────────────────────────────────────────────────
// The crowd behind the rim read as rows of one person (docs/LOOK-PASS-AUDIT.md finding 18): five baked bodies, every fan the
// same height and the same shade. With the bodies that ship, each fan and each card gets its own height (standing a little
// more than seated, whose hips must stay on the bench) and each fan its own shade (lighter or darker clothes and a slight warm
// or cool cast, through the thin instance's colour). The idle is already staggered per fan (Seat.phase). 0 = as before.
export const CROWD_VARIETY_V2 = 1;   // owner 2026-12-01: ON (was 0; docs/OWNER-DECISIONS.md 2026-12-01)
/** Height spread, as a fraction either way: a standing fan or card, a seated one. */
export const CROWD_HEIGHT_SPREAD = { standing: 0.07, seated: 0.025 } as const;
/** A fan's or card's own number in 0..1 from where it stands (the seat layout is seeded, so it is the same every load). */
function seatRand(s: Pick<Seat, 'pos'>, k: number): number { return rand01(Math.round(s.pos[0] * 97) ^ Math.round(s.pos[2] * 131), Math.round(s.pos[1] * 53) + k); }
/** Pure: the height scale of one fan or card (1 with the knob off). */
export function crowdHeightScale(s: Pick<Seat, 'pos' | 'posture'>, on: boolean): number {
  if (!on) return 1;
  const spread = s.posture === 'seated' ? CROWD_HEIGHT_SPREAD.seated : CROWD_HEIGHT_SPREAD.standing;
  return 1 + (seatRand(s, 1) * 2 - 1) * spread;
}
/** Pure: one fan's shade, RGBA multiplying its body's colours (null with the knob off: no colour buffer at all). */
export function crowdShade(s: Pick<Seat, 'pos'>, on: boolean, one = false): [number, number, number, number] | null {
  if (!on) return null;
  if (one) return crowdShadeOne(seatRand(s, 2), seatRand(s, 3));   // lane/one-look: a wider spread, so four or five bodies read as a crowd
  const v = 0.84 + seatRand(s, 2) * 0.24;            // 0.84 .. 1.08: darker and lighter clothes
  const warm = (seatRand(s, 3) - 0.5) * 0.08;        // a slight warm or cool cast, never a hue of its own
  return [v * (1 + warm), v, v * (1 - warm), 1];
}
/** `?lookon=crowdvariety` turns it on for one load (the A/B). */
export const crowdVarietyOn = (): boolean => feel('crowd.varietyV2', CROWD_VARIETY_V2) >= 0.5 || lookFeatureOn('crowdvariety');

// ── lane/perf-carry (2026-12-17; FEEL-PANEL "city-c8" carry-over): crowd.shareVat ──────────────────────────────────────────────
// city-c8 found that each fan block's Mesh.clone deep-copies its body's baked-animation manager, whose RawTexture.clone allocates a
// fresh float texture (~0.17 MB on the GPU) that nothing frees; it opted the city's life crowds out of the copy (`shareVat`). Every
// other caller (Venice's watchers, the court watchers, every mode's stands) asks through this switch. Each fan's own phase lives in
// its block's per-instance VAT numbers (loopOffset of Seat.phase), not in the manager, so sharing the manager keeps every fan out of
// step. 0 = those crowds clone as before (the city's life crowds always share).
export const CROWD_SHARE_VAT = 1;
/** Should a crowd's blocks share their body's VAT manager (no stray copy)? Read at mount. */
export const crowdShareVatOn = (): boolean => feel('crowd.shareVat', CROWD_SHARE_VAT) >= 0.5;

export function mountCrowd(scene: Scene, venue: CrowdVenue, opts: CrowdOptions = {}): CrowdHandle {
  const tier = crowdTierOf(opts.tier ?? (scene.metadata as { felTier?: string } | null)?.felTier);
  const seats = opts.seats ? [...opts.seats] : layoutSeats(venue, opts.seed ?? 11);   // lane/watchers: a caller's own seats
  const { fans, cards } = splitSeats(seats, tier, opts.scale ?? 1);
  // the director runs fans then cards: index i < fans.length is a fan, the rest are cards
  const all: Seat[] = [...fans, ...cards];
  // CROWD-FORGE-IDLE-1 v4: a forge front-row fan whose body carries its v4 cheer plays it for whole loops (bake.front[n].ranges is set only then)
  const fanFront: number[] = [];   // the front body index a fan wears, or -1 (a Meshy back-row body); filled by buildFans
  const director = new CrowdDirector(all.map((s) => ({ home: s.posture, along: s.along })), (fan, clip, planned) => {
    const fi = fanFront[fan];
    const own = fi !== undefined && fi >= 0 ? bake?.front[fi]?.ranges : undefined;
    // the v4 cheer, then the v4 set's applause (clap, seated clap): each plays whole 4 s loops on a body that carries it
    return own ? frontSetStepSeconds(clip, frontStepSeconds(clip, planned), own) : planned;
  });
  const rangesOfFan = (fan: number, b: CrowdBake): Record<CrowdClipName, ClipRange> => {
    const fi = fanFront[fan];
    return (fi !== undefined && fi >= 0 ? b.front[fi]?.ranges : undefined) ?? b.ranges;
  };
  const reduced = opts.reduced ?? (() => false);
  let disposed = false;
  let clock = 0;
  let still = false;
  let bake: CrowdBake | null = null;
  const blocks: FanBlock[] = [];
  const fanBlock: { block: FanBlock; slot: number }[][] = [];   // VENUE-SMOOTH-1: a forge fan is one slot in each of its parts' blocks
  const cardMeshes: Mesh[][] = [];   // [variant][pose]
  const cardBufs: Float32Array[][] = [];
  const cardSlot: { variant: number; slot: number; pose: CardPose; placed: boolean; yaw: number }[] = [];
  const cardCounts: number[][] = [];
  const animatingCards = new Set<number>();
  const owned: AbstractMesh[] = [];
  let cardMat: PBRMaterial | null = null;
  let atlas: CardAtlas | null = null;
  let benchMat: PBRMaterial | null = null;
  let quarantineFrames = 90;

  // ── the fans ────────────────────────────────────────────────────────────────────────────────────────────────────
  const buildFans = (b: CrowdBake): void => {
    const byKey = new Map<string, number[]>();
    const frontRow = frontRowOf(seats);   // VENUE-SMOOTH-1: forge bodies on each stand's front row, the Meshy bodies behind
    fans.forEach((s, i) => {
      const fb = fanBody(s, frontRow, b.front.length, b.bodies.length);
      fanFront[i] = fb.front ? fb.index : -1;
      const k = `${s.stand}|${fb.front ? 'f' : ''}${fb.index}`;
      (byKey.get(k) ?? byKey.set(k, []).get(k)!).push(i);
    });
    const place = new Matrix(), q = new Quaternion(), p = new Vector3(), sc = new Vector3();
    const variety = crowdVarietyOn();   // look pass B3: crowd.varietyV2 (0 = every fan as before)
    for (const [k, list] of byKey) {
      const [stand, bodyS] = k.split('|');
      const parts: CrowdBody[] = bodyS.startsWith('f') ? b.front[Number(bodyS.slice(1))].parts : [b.bodies[Number(bodyS)]];
      for (let pi = 0; pi < parts.length; pi++) {
      const body = parts[pi];
      // lane/city-c8 (opts.shareVat): the body's VAT manager off while it is cloned, so the clone does not copy it (below)
      const vat = opts.shareVat ? body.mesh.bakedVertexAnimationManager : null;
      if (vat) body.mesh.bakedVertexAnimationManager = null;
      const mesh = body.mesh.clone(`${CROWD_MESH}${stand}_${bodyS}${parts.length > 1 ? `_${pi}` : ''}`, null, true) as Mesh;
      if (vat) body.mesh.bakedVertexAnimationManager = vat;
      // its OWN geometry: a thin instance's extra buffers (the VAT numbers) are set on the geometry, so two blocks sharing
      // one would share one settings buffer (and a disposed block would leave the others drawing with none)
      mesh.makeGeometryUnique();
      mesh.parent = null;
      mesh.setEnabled(true);
      mesh.isPickable = false;
      mesh.receiveShadows = true;
      mesh.bakedVertexAnimationManager = body.manager;
      mesh.material = body.material ?? b.material;
      mesh.freezeWorldMatrix(body.w0);
      const mats = new Float32Array(16 * list.length), settings = new Float32Array(4 * list.length);
      const shades = variety ? new Float32Array(4 * list.length) : null;
      const index = new Map<number, number>();
      const lo = new Vector3(Infinity, Infinity, Infinity), hi = new Vector3(-Infinity, -Infinity, -Infinity);
      list.forEach((fi, j) => {
        const s = fans[fi];
        p.set(s.pos[0], s.pos[1], s.pos[2]);
        Quaternion.RotationYawPitchRollToRef(s.yaw, 0, 0, q);
        const h = crowdHeightScale(s, variety);
        Matrix.ComposeToRef(sc.set(h, h, h), q, p, place);
        body.w0.multiply(place).multiply(body.w0inv).copyToArray(mats, j * 16);
        const rg = rangesOfFan(fi, b);
        const shade = crowdShade(s, variety, sceneOneLook(scene));
        if (shades && shade) shades.set(shade, j * 4);
        const idle = s.posture === 'seated' ? rg.sit_idle : rg.stand_idle;
        settings.set([idle.start, idle.end, loopOffset(idle, s.phase), idle.speed], j * 4);
        index.set(fi, j);
        lo.minimizeInPlaceFromFloats(s.pos[0] - 1, s.pos[1] - 0.2, s.pos[2] - 1);
        hi.maximizeInPlaceFromFloats(s.pos[0] + 1, s.pos[1] + 2.5, s.pos[2] + 1);
      });
      mesh.thinInstanceSetBuffer('matrix', mats, 16, true);
      mesh.thinInstanceSetBuffer('bakedVertexAnimationSettingsInstanced', settings, 4, false);
      if (shades) mesh.thinInstanceSetBuffer('color', shades, 4, true);   // look pass B3: each fan's own shade (knob on only)
      // the block's cull volume, in the mesh's own space (its frozen world is the body's load transform)
      const corners = [lo, hi, new Vector3(lo.x, lo.y, hi.z), new Vector3(lo.x, hi.y, lo.z), new Vector3(hi.x, lo.y, lo.z), new Vector3(hi.x, hi.y, lo.z), new Vector3(hi.x, lo.y, hi.z), new Vector3(lo.x, hi.y, hi.z)]
        .map((c) => Vector3.TransformCoordinates(c, body.w0inv));
      const llo = corners.reduce((a, c) => Vector3.Minimize(a, c)), lhi = corners.reduce((a, c) => Vector3.Maximize(a, c));
      mesh.setBoundingInfo(new BoundingInfo(llo, lhi, body.w0));   // the world matrix is frozen: hand the box its world now
      mesh.doNotSyncBoundingInfo = true;
      const block: FanBlock = { mesh, settings, index, dirty: false, mats, w0: body.w0, w0inv: body.w0inv };
      blocks.push(block);
      list.forEach((fi, j) => { (fanBlock[fi] ??= []).push({ block, slot: j }); });
      owned.push(mesh);
      }
    }
  };

  const applyFan = (c: ClipChange): void => {
    const fbs = fanBlock[c.fan];
    if (!fbs || !bake) return;
    const r = rangesOfFan(c.fan, bake)[c.clip];
    const off = c.idle && c.since === -Infinity ? loopOffset(r, all[c.fan].phase) : startOffset(c.since, r);
    for (const fb of fbs) { fb.block.settings.set([r.start, r.end, off, r.speed], fb.slot * 4); fb.block.dirty = true; }
  };

  // ── the cards ───────────────────────────────────────────────────────────────────────────────────────────────────
  const buildCards = (a: CardAtlas): void => {
    cardMat = cardMaterial(scene, a);
    const per: number[][] = Array.from({ length: a.variants }, () => []);
    cards.forEach((_, j) => per[(cards[j].body + j) % a.variants].push(j));
    for (let v = 0; v < a.variants; v++) {
      cardMeshes[v] = []; cardBufs[v] = []; cardCounts[v] = [0, 0, 0, 0];
      const n = per[v].length;
      for (let pz = 0; pz < CARD_POSES; pz++) {
        const m = cardQuad(scene, `${CROWD_MESH}card_${v}_${pz}`, a.cell(v, pz as CardPose));
        m.material = cardMat;
        m.isPickable = false;
        m.receiveShadows = false;
        const buf = new Float32Array(Math.max(1, n) * 16);
        cardBufs[v][pz] = buf;
        cardMeshes[v][pz] = m;
        owned.push(m);
        if (n) { m.thinInstanceSetBuffer('matrix', buf, 16, false); m.alwaysSelectAsActiveMesh = true; }
        m.setEnabled(false);
      }
      per[v].forEach((j, slot) => {
        const s = cards[j];
        const yaw = Math.atan2(venue.eye[0] - s.pos[0], venue.eye[2] - s.pos[2]);
        const pose: CardPose = s.posture === 'seated' ? 0 : 2;
        cardSlot[j] = { variant: v, slot, pose, placed: false, yaw };
        writeCard(j, pose, 0);
      });
    }
    refreshCardMeshes();
  };
  const cardM = new Matrix(), cq = new Quaternion(), cp = new Vector3(), cs = new Vector3(CARD_W, CARD_H, 1);
  const cardVariety = crowdVarietyOn();   // look pass B3: each card its own height (crowd.varietyV2; off = CARD_W x CARD_H as before)
  const writeCard = (j: number, pose: CardPose, dy: number): void => {
    const c = cardSlot[j];
    if (!c) return;
    const s = cards[j];
    const moved = !c.placed || pose !== c.pose;
    if (c.placed && pose !== c.pose) {
      cardBufs[c.variant][c.pose].set(ZERO, c.slot * 16);
      cardCounts[c.variant][c.pose]--;
      cardMeshes[c.variant][c.pose].thinInstanceBufferUpdated('matrix');
    }
    if (moved) cardCounts[c.variant][pose]++;
    Quaternion.RotationYawPitchRollToRef(c.yaw, 0, 0, cq);
    cp.set(s.pos[0], s.pos[1] + dy, s.pos[2]);
    const ch = crowdHeightScale(s, cardVariety);
    Matrix.ComposeToRef(cs.set(CARD_W * ch, CARD_H * ch, 1), cq, cp, cardM);
    cardM.copyToArray(cardBufs[c.variant][pose], c.slot * 16);
    c.pose = pose; c.placed = true;
    cardMeshes[c.variant][pose].thinInstanceBufferUpdated('matrix');
  };
  const refreshCardMeshes = (): void => {
    for (let v = 0; v < cardMeshes.length; v++) for (let pz = 0; pz < CARD_POSES; pz++) {
      const m = cardMeshes[v][pz];
      const want = cardCounts[v][pz] > 0;
      if (m.isEnabled(false) !== want) m.setEnabled(want);
    }
  };
  /** A card's pose and hop for the clip it plays, `t` seconds in. */
  const cardFrame = (clip: CrowdClipName, t: number, calm: boolean): { pose: CardPose; dy: number } => {
    const base = CARD_POSE_OF[clip];
    if (clip === 'stand_cheer') {
      const ph = (t % 1.2) / 1.2;
      const upNow = ph > 0.2 && ph < 0.85;
      return { pose: upNow ? 3 : 2, dy: calm ? 0 : Math.max(0, Math.sin(ph * Math.PI * 2 * 2)) * 0.07 };
    }
    if (clip === 'sit_cheer') {
      const upNow = t > 0.2 && t < 1.3;
      return { pose: upNow ? 1 : 0, dy: calm ? 0 : Math.max(0, Math.sin(t * Math.PI * 3.8)) * 0.04 };
    }
    if (clip === 'rise') return { pose: t > 0.3 ? 2 : 0, dy: 0 };
    if (clip === 'sit_down') return { pose: t > 0.3 ? 0 : 2, dy: 0 };
    if (clip === 'sit_groan' || clip === 'stand_groan') return { pose: base, dy: -0.06 * Math.min(1, t / 0.4) * (t < 1.4 ? 1 : Math.max(0, (1.8 - t) / 0.4)) };
    if (clip === 'sit_clap' || clip === 'stand_clap') return { pose: base, dy: calm ? 0 : Math.abs(Math.sin(t * Math.PI * 6.6)) * 0.012 };
    return { pose: base, dy: 0 };
  };
  const applyCard = (c: ClipChange): void => {
    const j = c.fan - fans.length;
    if (!cardSlot[j]) return;
    if (c.idle) { animatingCards.delete(j); writeCard(j, CARD_POSE_OF[c.clip], 0); }
    else animatingCards.add(j);
  };

  // ── benches under seated rows that have no seats of their own ──────────────────────────────────────────────────
  const buildBenches = (): void => {
    const planks: number[] = [];
    for (const st of venue.stands) {
      if (!st.benches) continue;
      const [dz, dy] = st.step;
      const c = Math.cos(st.yaw), sn = Math.sin(st.yaw);
      const at = (x: number, lz: number, ly: number): [number, number, number] => [st.front[0] + x * c + lz * sn, st.front[1] + ly, st.front[2] - x * sn + lz * c];
      for (let r = 0; r < st.rows; r++) {
        const rowZ = -r * dz - dz * 0.5;
        // the footboard the row's feet rest on, and the seat plank behind it at seat height
        planks.push(...at(0, rowZ + 0.18, r * dy - 0.04), st.width, 0.08, 0.5, st.yaw);
        if (st.posture === 'seated') planks.push(...at(0, rowZ - 0.12, r * dy + SEAT_TOP_M - 0.04), st.width, 0.07, 0.36, st.yaw);
      }
      // the two side frames, from the front row's foot to the back row's seat
      const back = (st.rows - 1) * dy + SEAT_TOP_M;
      for (const side of [-1, 1]) {
        const x = side * (st.width / 2 + 0.05);
        planks.push(...at(x, -(st.rows * dz) / 2, back / 2 - 0.05), 0.1, back + 0.1, st.rows * dz, st.yaw);
      }
    }
    if (!planks.length) return;
    const box = MeshBuilder.CreateBox(`${CROWD_MESH}bleachers`, { size: 1 }, scene);
    benchMat = new PBRMaterial('crowd_bleachers_mat', scene);
    benchMat.albedoColor = Color3.FromHexString('#9aa3ad'); benchMat.metallic = 0.55; benchMat.roughness = 0.45;
    box.material = benchMat;
    box.isPickable = false;
    box.receiveShadows = true;
    const n = planks.length / 7;
    const mats = new Float32Array(16 * n);
    const m = new Matrix(), q = new Quaternion(), p = new Vector3(), sc = new Vector3();
    for (let i = 0; i < n; i++) {
      const o = i * 7;
      p.set(planks[o], planks[o + 1], planks[o + 2]); sc.set(planks[o + 3], planks[o + 4], planks[o + 5]);
      Quaternion.RotationYawPitchRollToRef(planks[o + 6], 0, 0, q);
      Matrix.ComposeToRef(sc, q, p, m);
      m.copyToArray(mats, i * 16);
    }
    box.thinInstanceSetBuffer('matrix', mats, 16, true);
    owned.push(box);
  };

  // ── keeping the crowd out of the passes it has no business in ───────────────────────────────────────────────────
  const quarantine = (): void => {
    const crowdMeshes = owned;
    for (const light of scene.lights) {
      const gens = (light as unknown as { getShadowGenerators?(): Map<unknown, { removeShadowCaster(m: AbstractMesh, d?: boolean): unknown; getShadowMap(): { renderList: AbstractMesh[] | null } | null }> | null }).getShadowGenerators?.();
      if (!gens) continue;
      for (const g of gens.values()) for (const m of crowdMeshes) if (g.getShadowMap()?.renderList?.includes(m)) g.removeShadowCaster(m, false);
    }
    for (const layer of scene.effectLayers) {
      const l = layer as unknown as { removeIncludedOnlyMesh?(m: AbstractMesh): void; hasMesh?(m: AbstractMesh): boolean };
      for (const m of crowdMeshes) if (l.hasMesh?.(m)) l.removeIncludedOnlyMesh?.(m);
    }
    for (const t of scene.textures) {
      const list = (t as unknown as { renderList?: AbstractMesh[] | null }).renderList;
      if (!list || t.name === 'crowd_card_atlas') continue;
      for (const m of crowdMeshes) { const i = list.indexOf(m); if (i >= 0) list.splice(i, 1); }
    }
    for (const m of crowdMeshes) m.renderOutline = false;
  };

  // ── the clock ───────────────────────────────────────────────────────────────────────────────────────────────────
  let obs: Observer<Scene> | null = null;
  const tick = (): void => {
    if (disposed) return;
    const dt = Math.min(0.1, Math.max(0, scene.getEngine().getDeltaTime() / 1000));
    if (!still) clock += dt;
    bake?.setClock(clock);
    if (quarantineFrames > 0) { quarantineFrames--; if (quarantineFrames % 15 === 0 || quarantineFrames > 85) quarantine(); }
    const changes = director.tick(clock);
    for (const c of changes) { if (c.fan < fans.length) applyFan(c); else applyCard(c); }
    for (const b of blocks) if (b.dirty) { b.dirty = false; b.mesh.thinInstanceBufferUpdated('bakedVertexAnimationSettingsInstanced'); }
    if (animatingCards.size && !still) {
      const calm = reduced();
      for (const j of animatingCards) {
        const i = j + fans.length;
        const t = clock - director.sinceOf(i);
        const f = cardFrame(director.clipOf(i), t, calm);
        writeCard(j, f.pose, f.dy);
      }
    }
    if (changes.length || animatingCards.size) refreshCardMeshes();
  };
  const ready = (async (): Promise<boolean> => {
    // NOT DURING THE MODE'S LOAD: the harness gives load() a watchdog, and five GLBs, the bake and the card snapshot are
    // the crowd's business, not the venue's — they start once the scene has drawn `deferFrames` frames of play
    if ((opts.deferFrames ?? DEFER_FRAMES) > 0) await afterFrames(scene, opts.deferFrames ?? DEFER_FRAMES);
    if (disposed) return false;
    buildBenches();
    if (tier !== 'mobile' && fans.length + cards.length > 0) {
      bake = await crowdBake(scene, opts.bodies);
      if (disposed) return false;
      if (bake) {
        buildFans(bake);
        if (cards.length) { atlas = await snapshotAtlas(scene, bake); if (disposed) { atlas.dispose(); return false; } }
      }
    }
    if (!atlas && cards.length) atlas = sceneOneLook(scene) ? paintAtlas(scene, 4, opts.seed ?? 5, CARD_CLOTHES) : paintAtlas(scene, 4, opts.seed ?? 5);
    if (atlas && cards.length) buildCards(atlas);
    quarantine();
    obs = scene.onBeforeRenderObservable.add(tick);
    return blocks.length > 0 || cards.length > 0;
  })().catch((e) => { console.warn('[FEL-CROWD] crowd not built', (e as Error)?.message ?? e); return false; });

  const target = {
    setPerfLevel(level: Readonly<PerfLevel>): void { still = level.crowd === 'still'; },
  };
  const unperf = registerPerfTarget(scene, target);

  return {
    tier, seats: seats.length, fans: fans.length, cards: cards.length, ready, director,
    react(kind: ReactionKind, strength = 1): void {
      if (disposed) return;
      director.react(kind, strength, clock, reduced());
    },
    reactSeat(seat: number, kind: ReactionKind, strength = 1): void {   // quality pass 13
      const fi = disposed || !seats[seat] ? -1 : fans.indexOf(seats[seat]);
      if (fi >= 0) director.reactOne(fi, kind, strength, clock, reduced());
    },
    poseSeat(seat: number, pose: { yaw: number; dx?: number; dz?: number } | null): void {   // quality pass 13
      const s = disposed ? undefined : seats[seat];
      const fbs = s ? fanBlock[fans.indexOf(s)] : undefined;
      if (!s || !fbs) return;
      const h = crowdHeightScale(s, crowdVarietyOn());
      const place = Matrix.Compose(new Vector3(h, h, h), Quaternion.RotationYawPitchRoll(pose ? pose.yaw : s.yaw, 0, 0), new Vector3(s.pos[0] + (pose?.dx ?? 0), s.pos[1], s.pos[2] + (pose?.dz ?? 0)));
      for (const fb of fbs) {
        fb.block.w0.multiply(place).multiply(fb.block.w0inv).copyToArray(fb.block.mats, fb.slot * 16);
        fb.block.mesh.thinInstanceSetBuffer('matrix', fb.block.mats, 16, true);
      }
    },
    meshes: () => owned.slice(),
    dispose(): void {
      if (disposed) return;
      disposed = true;
      unperf();
      if (obs) scene.onBeforeRenderObservable.remove(obs);
      for (const m of owned) m.dispose(false, false);
      cardMat?.dispose(); benchMat?.dispose();
      atlas?.dispose();
    },
  };
}
