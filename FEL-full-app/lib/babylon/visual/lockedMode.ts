/** The locked modes for this lane's files: a pointer to the one list, `scene/lookPolicy.ts` LOCKED_MODES. Karate Endless is on it (owner, 2026-12-29); it stays as it is on main, repairs of 2026-12-28 included. */
import type { Scene } from '@babylonjs/core';
import { isLockedMode, sceneModeId } from '../scene/lookPolicy';

/** `scene.metadata.felModeId` is set by the look stack before a mode loads anything. */
export const modeIsLocked = (scene: Scene): boolean => isLockedMode(sceneModeId(scene));
