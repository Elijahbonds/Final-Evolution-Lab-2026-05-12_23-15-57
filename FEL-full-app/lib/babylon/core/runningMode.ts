import { isLockedMode } from '../scene/lookPolicy';

/** The mode whose scene was made last (lookStack.ts sets it beside `scene.metadata.felModeId`), for rules that no scene is handed to. */
let running: string | null = null;
export const setRunningMode = (id: string | null): void => { running = id; };
/** The mode being played, or null before the first. */
export const runningMode = (): string | null => running;
/** The mode being played is a locked one (scene/lookPolicy.ts LOCKED_MODES): it plays and looks as it did, whatever the shared switches say. */
export const inLockedMode = (): boolean => isLockedMode(running);
