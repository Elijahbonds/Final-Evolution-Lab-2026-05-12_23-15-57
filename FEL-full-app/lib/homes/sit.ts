/**
 * HOMES AND BUILDINGS: the player's body on a seat or a bed (lane/homes-cities). Drawing only: the walker stays where they stood, in front of
 * the furniture (it is solid), and the body is carried onto the cushion by a node between it and its pose node; a step in any direction, or
 * the button, brings it back. The two poses are built on the player's own rig the first time they are needed, so a walk that never sits
 * pays nothing, and they are core clips (no sport's).
 */
import { Color3, Mesh, StandardMaterial, TransformNode, Vector3, VertexData, type AbstractMesh, type AnimationGroup, type Scene, type Skeleton } from '@babylonjs/core';
import type { HubRider } from '../babylon/modes/VeniceHubMode';
import { boneNode } from '../babylon/anim/boneLookup';
import { buildPoseClip, type Deg3, type PoseKey } from '../babylon/anim/poseClip';

export const SIT_CLIP = 'home_sit', LIE_CLIP = 'home_lie';
/** How long the body takes onto the seat and off it (s); the hip joints' height over the cushion; how far a step stands you up. [TUNE] */
export const SIT = { ease: 0.45, over: 0.125, step: 0.06 } as const;

const SIT_LEGS: Record<string, Deg3> = { LeftUpLeg: [-74, 0, 6], RightUpLeg: [-74, 0, -6], LeftLeg: [78, 0, 0], RightLeg: [78, 0, 0], LeftFoot: [0, 0, 0], RightFoot: [0, 0, 0] };
const LIE_LEGS: Record<string, Deg3> = { LeftUpLeg: [0, 0, 3], RightUpLeg: [0, 0, -3], LeftLeg: [3, 0, 0], RightLeg: [3, 0, 0] };   // flat on the mattress
/** Seated at rest: a small lean back, the hands on the thighs, a slow breath. */
export function buildSit(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const key = (t: number, spine: number, neck: Deg3): PoseKey => ({ t, bones: { Hips: [0, 0, 0], Spine: [spine, 0, 0], Neck: neck, ...SIT_LEGS }, hands: { Left: [-0.17, 1.06, 0.3], Right: [0.17, 1.06, 0.3] }, poles: { Left: [-0.7, -0.4, -0.6], Right: [0.7, -0.4, -0.6] } });
  return buildPoseClip(scene, sk, SIT_CLIP, 4, [key(0, -5, [4, 0, 0]), key(2, -2.5, [3, 8, 0]), key(4, -5, [4, 0, 0])]);
}
/** On the back under the cover, the arms along the sides. */
export function buildLie(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const key = (t: number, up: number): PoseKey => ({ t, bones: { Hips: [0, 0, 0], Spine: [1 + up, 0, 0], Neck: [8, 0, 0], ...LIE_LEGS }, hands: { Left: [-0.24, 0.86, 0.03], Right: [0.24, 0.86, 0.03] }, poles: { Left: [-0.9, 0, -0.2], Right: [0.9, 0, -0.2] } });
  return buildPoseClip(scene, sk, LIE_CLIP, 5, [key(0, 0), key(2.5, 2), key(5, 0)]);
}

/** The cover over someone in bed: from the ribs to past the toes, rising over the body and lying down on the mattress round it. Its own metres:
 *  the hips at the origin, the head toward -z, y from the mattress. Pure. */
export const COVER = { half: 0.4, head: -0.3, foot: 1.16 } as const;
export function coverShape(): { pos: number[]; idx: number[] } {
  const NX = 14, NZ = 18, pos: number[] = [], idx: number[] = [], bump = (k: number): number => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
    const x = -COVER.half + (2 * COVER.half * i) / NX, z = COVER.head + ((COVER.foot - COVER.head) * j) / NZ, over = bump((0.36 - Math.abs(x)) / 0.13);
    const body = 0.33 - 0.05 * bump((z - 0.1) / 0.5), toes = 0.12 * bump((z - 0.78) / 0.16), end = bump((COVER.foot - z) / 0.1);   // the chest, lower over the shins, up over the toes, then down to the mattress
    pos.push(x, 0.035 + over * (body + toes) * end + 0.006 * Math.sin(x * 23 + z * 9), z);
  }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1; idx.push(a, c, b, b, c, c + 1); }
  return { pos, idx };
}

export interface SeatPlace { /** the bed's paint (a cover is drawn over whoever lies down) */ cover?: string; x: number; y: number; z: number; /** the way the seat faces */ yaw: number; pose: 'sit' | 'lie' }
export interface Sitter { seated(): boolean; sit(p: SeatPlace): boolean; up(): void; /** after the walker moved this frame */ frame(dt: number, at: { x: number; z: number }): void; dispose(): void }

export function mountSitter(scene: Scene, rider: HubRider | undefined): Sitter {
  let node: TransformNode | null = null, home: TransformNode | null = null, seat: SeatPlace | null = null, k = 0, want = 0, from = { x: 0, z: 0 }, hips = 0.95;
  // A skinned part is judged on or off the screen by a box that does not follow the pose: seated, the shoes were left out of the picture and the
  // legs ended bare. While a seat is in use every part of the body is drawn; the ring under the player, which would cut through it, is not.
  let kept: Array<[AbstractMesh, boolean]> = [], ring: AbstractMesh | null = null, cover: Mesh | null = null, cloth: StandardMaterial | null = null;
  const whole = (on: boolean): void => {
    if (on) { if (!rider) return; if (!kept.length) kept = rider.model.getChildMeshes(false).map((m) => [m, m.alwaysSelectAsActiveMesh]); for (const [m] of kept) m.alwaysSelectAsActiveMesh = true; ring ??= scene.getMeshByName('player_ring'); if (ring) ring.isVisible = false; return; }
    for (const [m, was] of kept) if (!m.isDisposed()) m.alwaysSelectAsActiveMesh = was; kept = [];
    if (ring && !ring.isDisposed()) ring.isVisible = true; ring = null;
  };
  const drawCover = (p: SeatPlace): void => {
    cover?.dispose(); cover = null;
    if (!p.cover) return;
    const g = coverShape(), v = new VertexData(), nrm: number[] = []; VertexData.ComputeNormals(g.pos, g.idx, nrm); if (nrm[1] < 0) { for (let i = 0; i < nrm.length; i++) nrm[i] = -nrm[i]; for (let i = 0; i < g.idx.length; i += 3) [g.idx[i + 1], g.idx[i + 2]] = [g.idx[i + 2], g.idx[i + 1]]; }
    v.positions = g.pos; v.indices = g.idx; v.normals = nrm; cover = new Mesh('venue_props_home_cover', scene); v.applyToMesh(cover, true); cover.isPickable = false; cover.metadata = { felNoFade: true };
    if (!cloth) { cloth = new StandardMaterial('home_cover', scene); cloth.specularColor = Color3.Black(); cloth.backFaceCulling = false; }
    const c = Color3.FromHexString(p.cover).toLinearSpace(); cloth.diffuseColor = c.scale(0.6); cloth.emissiveColor = c.scale(0.2); cover.material = cloth; cover.position.set(p.x, p.y, p.z); cover.rotation.y = p.yaw; cover.visibility = 0;
  };
  const skeleton = (): Skeleton | null => rider?.model.getChildMeshes(false).find((m) => m.skeleton)?.skeleton ?? null;
  const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
  const off = (): void => { if (node && rider) { rider.model.parent = home; node.dispose(); } whole(false); cover?.dispose(); cover = null; node = null; seat = null; k = 0; want = 0; };
  const rest = (): void => { rider?.animator.play(rider.clip() ?? 'bball_idle_stand', { loop: true, fadeSec: 0.3 }); };
  return {
    seated: () => want === 1,
    sit(p) {
      if (!rider) return false;
      const sk = skeleton(), clip = p.pose === 'lie' ? LIE_CLIP : SIT_CLIP;
      if (!sk) return false;
      if (!rider.animator.clipNames.has(clip)) { const g = (p.pose === 'lie' ? buildLie : buildSit)(scene, sk); if (!g) return false; rider.animator.register(g); }
      if (!node) {
        const root = rider.body, h = boneNode(sk, 'Hips');
        root.computeWorldMatrix(true); if (h) { h.computeWorldMatrix(true); hips = Math.max(0.6, h.getAbsolutePosition().y - root.getAbsolutePosition().y); }
        home = rider.model.parent as TransformNode | null; node = new TransformNode('home_seat', scene); node.parent = home; rider.model.parent = node;
      }
      whole(true); drawCover(p); seat = p; want = 1; const b = rider.body.getAbsolutePosition(); from = { x: b.x, z: b.z };
      rider.animator.play(clip, { loop: true, fadeSec: 0.3 });
      return true;
    },
    up() { if (want) { want = 0; rest(); } },
    frame(dt, at) {
      if (!node || !seat || !rider) return;
      if (want && Math.hypot(at.x - from.x, at.z - from.z) > SIT.step) { want = 0; rest(); }
      k = Math.max(0, Math.min(1, k + ((want ? 1 : -1) * dt) / SIT.ease));
      if (!want && k === 0) { off(); return; }
      if (ring) ring.isVisible = false;
      if (cover) cover.visibility = Math.max(0, k * 2 - 1);   // drawn up once you are down, off before you are up
      const s = k * k * (3 - 2 * k), b = rider.body.getAbsolutePosition(), yaw = rider.body.rotationQuaternion ? rider.body.rotationQuaternion.toEulerAngles().y : rider.body.rotation.y, c = Math.cos(yaw), q = Math.sin(yaw);
      // lying: the body tips back about its hips, its head toward the pillow (the thing's back)
      const lie = seat.pose === 'lie', dx = seat.x - b.x, dz = seat.z - b.z, turn = wrap(seat.yaw - yaw), over = lie ? 0.12 : SIT.over;
      const lx = dx * c - dz * q, lz = dx * q + dz * c, tip = lie ? -Math.PI / 2 : 0;   // the world step in the body's own frame
      node.rotation.set(tip * s, turn * s, 0);
      const wantHips = new Vector3(lx, seat.y + over - b.y, lz), a = node.rotation.y, up = hips * Math.cos(tip * s), fwd = hips * Math.sin(tip * s);   // where the tipped body's hips are from its foot
      node.position.set((wantHips.x) * s - Math.sin(a) * fwd * 1, (wantHips.y - hips) * s + (hips - up) * 1, (wantHips.z) * s - Math.cos(a) * fwd * 1);
    },
    dispose() { if (want) rest(); off(); cloth?.dispose(); },
  };
}
