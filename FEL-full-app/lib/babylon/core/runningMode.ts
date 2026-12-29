/** The mode whose scene was made last (lookStack.ts sets it beside `scene.metadata.felModeId`), for rules that no scene is handed to. */
let running: string | null = null;
export const setRunningMode = (id: string | null): void => { running = id; };
/** Karate Endless ("The Hundred", mode id 'karate') is a LOCKED mode (owner, 2026-12-29): it plays as it did before whatever the shared fight switches say. */
export const inLockedHorde = (): boolean => running === 'karate';
