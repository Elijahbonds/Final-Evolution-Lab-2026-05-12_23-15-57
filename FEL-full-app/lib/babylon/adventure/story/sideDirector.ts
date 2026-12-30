/**
 * The side stories in a story session (quality pass 24; story/sideStories.ts has the model). Built by StorySession only while
 * `advStory.sideStories` is on. It never runs during a chapter: a chapter in progress, or one waiting to start, comes first.
 *
 *   offering    in free roam, the first side story (in the data's order) that this map and cast can play, that is unlocked and not
 *               done. `hint()` is its HUD line, `offer()` where it waits.
 *   starting    stand on its start spawn for SIDE_START_HOLD_SEC, having first been somewhere else: a story never starts under a
 *               player who merely loaded in or finished a chapter on that spot. It then plays through the session's own chapter
 *               runner (`aside`), so the dialogue box, the HUD line, the taps and the skips are the ones a chapter uses.
 *   the place   `side.active` and `<id>.beat` in `story.flags`, written as each beat starts, so a save taken mid-story resumes at
 *               that beat (`resume()`, from StorySession.start). At the end both are removed and `<id>.done` is set.
 *   the reward  at the end: Adventure XP through the story's grant, and (when the data says so) a story fusion.
 * Pure: no Babylon. Every number is new and never felt.
 */

import type { AdventureSave, Vec3 } from '../contracts';
import type { ChapterRunner, RunnerEvent } from './chapter';
import {
  SIDE_ACTIVE_FLAG, sideActiveId, sideBeatFlag, sideChapter, sideDone, sideDoneFlag, sideLog, sidePlayable, sideUnlocked,
  type SideStory, type SideTrackerRow, type SideUnlockInputs,
} from './sideStories';

/** Seconds standing on a side story's start before it begins. assumption: long enough not to fire on a run-through. Never felt. */
export const SIDE_START_HOLD_SEC = 1.5;

export interface SideDirectorOptions {
  stories: readonly SideStory[];
  save: () => AdventureSave;
  runner: ChapterRunner;
  /** World ids of the session's map, and the cast ids of its index. */
  worlds: ReadonlySet<string>;
  cast: ReadonlySet<string>;
  playerPos: () => Readonly<Vec3>;
  playerGrounded: () => boolean;
  spawnPos: (worldId: string, spawnId: string) => Readonly<Vec3> | null;
  /** The partner's bond now (0..100). */
  bond: () => number;
  /** The player's reputation step, as a plain number (nothing passes one yet: 0). */
  reputationStep: () => number;
  grantXp: (amount: number) => void;
  storyFuse: () => void;
  /** quality pass 30 (wave 8): a side story finished, its XP and its fusion already given (the session raises its end card). */
  onDone?: (story: SideStory, xp: number) => void;
}

export type SideEvent =
  | { kind: 'start'; id: string; resumed: boolean }
  | { kind: 'beat'; id: string; beatId: string }
  | { kind: 'done'; id: string; xp: number; fused: boolean };

export class SideStoryDirector {
  /** Every side event, in order (tests, probes). */
  readonly log: SideEvent[] = [];
  private readonly playable: SideStory[];
  private current: SideStory | null = null;
  /** The player has been seen off a story's start since it last could not start there (see the header). */
  private readonly armed = new Set<string>();
  private holdSec = 0;

  constructor(private readonly o: SideDirectorOptions) {
    this.playable = o.stories.filter((s) => sidePlayable(s, o.worlds, o.cast));
  }

  /** The side story playing now, or null. */
  get active(): SideStory | null { return this.current; }
  /** Does the runner's current chapter belong to a side story (the session routes its events here)? */
  owns(chapterId: string | null): boolean { return !!this.current && this.current.id === chapterId; }

  inputs(): SideUnlockInputs {
    return { flags: this.o.save().story.flags, bond: this.o.bond(), reputationStep: this.o.reputationStep() };
  }

  /** Every playable side story's tracker row. */
  rows(): SideTrackerRow[] { return sideLog(this.playable, this.inputs()); }

  /** The side story waiting to be picked up, and where. Null while one plays, and while none is unlocked. */
  offer(): { story: SideStory; pos: Readonly<Vec3>; radiusM: number } | null {
    if (this.current) return null;
    const i = this.inputs();
    for (const s of this.playable) {
      if (sideDone(s, i.flags) || !sideUnlocked(s, i).ok) continue;
      const pos = this.o.spawnPos(s.start.worldId, s.start.spawnId);
      if (pos) return { story: s, pos, radiusM: s.start.radiusM };
    }
    return null;
  }

  /** The HUD's line for a side story that waits (null = none). The mode reads it through story/sideHud.ts (quality wave 6). */
  hint(): string | null { return this.offer()?.story.hint ?? null; }

  /** A save that was mid side story: pick it up at its beat. Called once the session knows no chapter is waiting. */
  resume(): boolean {
    if (this.current || this.o.runner.running) return false;
    const flags = this.o.save().story.flags;
    const id = sideActiveId(flags);
    const s = id ? this.playable.find((x) => x.id === id) : null;
    if (!s || sideDone(s, flags)) return false;
    const beat = flags[sideBeatFlag(s.id)];
    this.begin(s, typeof beat === 'string' ? beat : null, true);
    return true;
  }

  /** Once per step in free roam (the session calls it only when no chapter is running or waiting). */
  update(dt: number): void {
    if (this.current || this.o.runner.running) return;
    const off = this.offer();
    if (!off) { this.holdSec = 0; return; }
    const p = this.o.playerPos();
    const inside = Math.hypot(p.x - off.pos.x, p.z - off.pos.z) <= off.radiusM && Math.abs(p.y - off.pos.y) <= 2;
    if (!inside) { this.armed.add(off.story.id); this.holdSec = 0; return; }
    if (!this.armed.has(off.story.id) || !this.o.playerGrounded()) { this.holdSec = 0; return; }
    this.holdSec += dt > 0 ? dt : 0;
    if (this.holdSec >= SIDE_START_HOLD_SEC) this.begin(off.story, null, false);
  }

  /** The runner's events while a side story plays (the session routes them here). */
  onRunnerEvent(e: RunnerEvent): void {
    const s = this.current;
    if (!s) return;
    const flags = this.o.save().story.flags;
    if (e.kind === 'beat') {
      flags[SIDE_ACTIVE_FLAG] = s.id;
      flags[sideBeatFlag(s.id)] = e.beatId;
      this.log.push({ kind: 'beat', id: s.id, beatId: e.beatId });
    } else if (e.kind === 'chapter') {
      delete flags[SIDE_ACTIVE_FLAG];
      delete flags[sideBeatFlag(s.id)];
      flags[sideDoneFlag(s.id)] = true;
      this.current = null;
      this.armed.clear();
      this.holdSec = 0;
      const xp = s.reward.xp > 0 ? s.reward.xp : 0;
      if (xp > 0) this.o.grantXp(xp);
      if (s.reward.fuse) this.o.storyFuse();
      this.log.push({ kind: 'done', id: s.id, xp, fused: !!s.reward.fuse });
      this.o.onDone?.(s, xp);
    }
  }

  private begin(s: SideStory, fromBeatId: string | null, resumed: boolean): void {
    this.current = s;
    this.holdSec = 0;
    this.log.push({ kind: 'start', id: s.id, resumed });
    this.o.runner.start(sideChapter(s), fromBeatId, { aside: true });
  }
}
