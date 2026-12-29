// hordeReuse (lane/fight-b, 2026-12-23): a horde rig that comes back stands up.
//
// A knocked-out agent's rig is parked and handed to the next spawn. The knockdown clip lowers the hips to the floor; the stance and the
// step clips turn joints only, so nothing raised them again and the agent fought the next wave waist-deep in the floor (seen on a phone
// and in the shipped build alike). Its hips go back to where they were when the rig first loaded.
import type { Skeleton, Vector3 } from '@babylonjs/core';
import { boneNode } from '../anim/boneLookup';
import { feel } from '../../feel-panel/feel';

/** 1 = a reused horde rig stands at its own height; 0 = it keeps the height its knockdown left it at (as before). */
export const HORDE_STAND_UP = 1;
export const hordeStandUp = (): boolean => feel('combat.hordeStandUp', HORDE_STAND_UP) >= 0.5;

const stood = new WeakMap<Skeleton, Vector3>();
/** A rig just loaded: remember where its hips are. */
export function rememberHips(sk: Skeleton): void { const h = boneNode(sk, 'Hips'); if (h && !stood.has(sk)) stood.set(sk, h.position.clone()); }
/** A parked rig is back: hips to that place. Call it before the ground lock measures them. */
export function standUp(sk: Skeleton): void { const p = stood.get(sk), h = p && boneNode(sk, 'Hips'); if (h && p && hordeStandUp()) h.position.copyFrom(p); }
