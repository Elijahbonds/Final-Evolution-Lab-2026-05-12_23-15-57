/**
 * HOMES AND BUILDINGS: the player's body on a seat or a bed (lane/homes-cities). Drawing only: the walker stays where they stood, in front of
 * the furniture (it is solid), and the body is carried onto the cushion by a node between it and its pose node; a step in any direction, or
 * the button, brings it back. The two poses are built on the player's own rig the first time they are needed, so a walk that never sits
 * pays nothing, and they are core clips (no sport's).
 */
import { TransformNode, Vector3, type AnimationGroup, type Scene, type Skeleton } from '@babylonjs/core';
import type { HubRider } from '../babylon/modes/VeniceHubMode';
import { boneNode } from '../babylon/anim/boneLookup';
import { buildPoseClip, type Deg3, type PoseKey } from '../babylon/anim/poseClip';

export const SIT_CLIP = 'home_sit', LIE_CLIP = 'home_lie';
/** How long the body takes onto the seat and off it (s); the hip joints' height over the cushion; how far a step stands you up. [TUNE] */
export const SIT = { ease: 0.45, over: 0.125, step: 0.06 } as const;

const SIT_LEGS: Record<string, Deg3> = { LeftUpLeg: [-74, 0, 6], RightUpLeg: [-74, 0, -6], LeftLeg: [78, 0, 0], RightLeg: [78, 0, 0], LeftFoot: [0, 0, 0], RightFoot: [0, 0, 0] };
const LIE_LEGS: Record<string, Deg3> = { LeftUpLeg: [-3, 0, 5], RightUpLeg: [-14, 0, -4], LeftLeg: [5, 0, 0], RightLeg: [26, 0, 0] };
/** Seated at rest: a small lean back, the hands on the thighs, a slow breath. */
export function buildSit(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const key = (t: number, spine: number, neck: Deg3): PoseKey => ({ t, bones: { Hips: [0, 0, 0], Spine: [spine, 0, 0], Neck: neck, ...SIT_LEGS }, hands: { Left: [-0.17, 1.06, 0.3], Right: [0.17, 1.06, 0.3] }, poles: { Left: [-0.7, -0.4, -0.6], Right: [0.7, -0.4, -0.6] } });
  return buildPoseClip(scene, sk, SIT_CLIP, 4, [key(0, -5, [4, 0, 0]), key(2, -2.5, [3, 8, 0]), key(4, -5, [4, 0, 0])]);
}
/** On the back: one hand on the belly, one beside you. */
export function buildLie(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const key = (t: number, up: number): PoseKey => ({ t, bones: { Hips: [0, 0, 0], Spine: [1 + up, 0, 0], Neck: [8, 0, 0], ...LIE_LEGS }, hands: { Left: [-0.3, 0.86, 0.04], Right: [0.03, 1.1, 0.16 + up * 0.004] }, poles: { Left: [-0.9, 0, -0.2], Right: [0.95, -0.2, -0.1] } });
  return buildPoseClip(scene, sk, LIE_CLIP, 5, [key(0, 0), key(2.5, 2), key(5, 0)]);
}

export interface SeatPlace { x: number; y: number; z: number; /** the way the seat faces */ yaw: number; pose: 'sit' | 'lie' }
export interface Sitter { seated(): boolean; sit(p: SeatPlace): boolean; up(): void; /** after the walker moved this frame */ frame(dt: number, at: { x: number; z: number }): void; dispose(): void }

export function mountSitter(scene: Scene, rider: HubRider | undefined): Sitter {
  let node: TransformNode | null = null, home: TransformNode | null = null, seat: SeatPlace | null = null, k = 0, want = 0, from = { x: 0, z: 0 }, hips = 0.95;
  const skeleton = (): Skeleton | null => rider?.model.getChildMeshes(false).find((m) => m.skeleton)?.skeleton ?? null;
  const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
  const off = (): void => { if (node && rider) { rider.model.parent = home; node.dispose(); } node = null; seat = null; k = 0; want = 0; };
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
      seat = p; want = 1; const b = rider.body.getAbsolutePosition(); from = { x: b.x, z: b.z };
      rider.animator.play(clip, { loop: true, fadeSec: 0.3 });
      return true;
    },
    up() { if (want) { want = 0; rest(); } },
    frame(dt, at) {
      if (!node || !seat || !rider) return;
      if (want && Math.hypot(at.x - from.x, at.z - from.z) > SIT.step) { want = 0; rest(); }
      k = Math.max(0, Math.min(1, k + ((want ? 1 : -1) * dt) / SIT.ease));
      if (!want && k === 0) { off(); return; }
      const s = k * k * (3 - 2 * k), b = rider.body.getAbsolutePosition(), yaw = rider.body.rotationQuaternion ? rider.body.rotationQuaternion.toEulerAngles().y : rider.body.rotation.y, c = Math.cos(yaw), q = Math.sin(yaw);
      // lying: the body tips back about its hips, its head toward the pillow (the thing's back)
      const lie = seat.pose === 'lie', dx = seat.x - b.x, dz = seat.z - b.z, turn = wrap(seat.yaw - yaw), over = lie ? 0.12 : SIT.over;
      const lx = dx * c - dz * q, lz = dx * q + dz * c, tip = lie ? -Math.PI / 2 : 0;   // the world step in the body's own frame
      node.rotation.set(tip * s, turn * s, 0);
      const wantHips = new Vector3(lx, seat.y + over - b.y, lz), a = node.rotation.y, up = hips * Math.cos(tip * s), fwd = hips * Math.sin(tip * s);   // where the tipped body's hips are from its foot
      node.position.set((wantHips.x) * s - Math.sin(a) * fwd * 1, (wantHips.y - hips) * s + (hips - up) * 1, (wantHips.z) * s - Math.cos(a) * fwd * 1);
    },
    dispose() { if (want) rest(); off(); },
  };
}
