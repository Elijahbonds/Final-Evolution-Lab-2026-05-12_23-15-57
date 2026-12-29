/**
 * KARATE ENDLESS IS LOCKED (owner, 2026-12-29: it "must look and play exactly as it did before"). It shares files with the other fight modes, so what this lane
 * mended or added in those files asks here first, and leaves that mode as it was: no new effects, and none of the three repairs of 2026-12-28 (the phone's slam
 * crack, the kit models whose shader did not compile, and with them the scene that never became ready).
 */
import type { Scene } from '@babylonjs/core';

export const LOCKED_MODE = 'karate';
/** `scene.metadata.felModeId` is set by the look stack before a mode loads anything. */
export const modeIsLocked = (scene: Scene): boolean => (scene.metadata as { felModeId?: string } | null)?.felModeId === LOCKED_MODE;
