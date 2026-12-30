/**
 * QUALITY PASS 30 (wave 8 loose end of pass 17, `advWin.result`; no new switch, no new number): HOW THE FIGHTS ENDED, for a
 * card. Pass 17 wrote one result record per end of a fight (`combat.winState()`), and one HUD line read it for three
 * seconds. This is the tally an end card reads: how many foes the local player's side sent off, by how each fight ended,
 * and how many times the player was put back after a ring-out.
 *
 *   who feeds it   the combat view (combat/view.ts), from the win record's own listener, so every face that mounts the view
 *                  (the story, the yard, the Battle Royale) feeds the same tally and no mode file changes.
 *   who reads it   components/adventure/FightEnds.tsx, through React's useSyncExternalStore.
 *   switch off     `advWin.result` at 0 writes no record, so nothing is ever noted, the tally stays the one frozen EMPTY
 *                  object, and the card draws nothing.
 *   how long       one page visit: the view empties it when it mounts. It is not saved.
 *
 * Words: foes are restored, never harmed. assumption: the card's words are an agent's drafts (the owner names things).
 * Pure: no Babylon, no DOM, no clock.
 */

import type { ActorId } from '../contracts';
import { FIGHT_ENDS, type FightEnd, type FightResult } from './winConditions';

export interface FightEndTally {
  /** Foes the local player's side sent off, by how the fight ended. */
  restored: number;
  ringOut: number;
  postureFinish: number;
  /** Times the local player was pushed out of a ring and the round started again. */
  restarts: number;
}

export const EMPTY_FIGHT_ENDS: Readonly<FightEndTally> = Object.freeze({ restored: 0, ringOut: 0, postureFinish: 0, restarts: 0 });

/** The words a card says for each end (sentence case; the HUD line's own words are winConditions.ts RESULT_WORDS). Drafts. */
export const FIGHT_END_CARD_WORDS: Readonly<Record<FightEnd, string>> = {
  restored: 'Restored',
  ringOut: 'Out of the ring',
  postureFinish: 'Posture finish',
};
export const FIGHT_END_RESTART_WORDS = 'You were pushed out of the ring and the round started again';
export const FIGHT_END_HEADING = 'How your fights ended';

export const fightEndTotal = (t: Readonly<FightEndTally>): number => t.restored + t.ringOut + t.postureFinish + t.restarts;

/** The card's rows, in a fixed order, only the ends that happened. Empty for an empty tally. */
export function fightEndRows(t: Readonly<FightEndTally>): { key: string; words: string; count: number }[] {
  const out: { key: string; words: string; count: number }[] = [];
  for (const how of FIGHT_ENDS) if (t[how] > 0) out.push({ key: how, words: FIGHT_END_CARD_WORDS[how], count: t[how] });
  if (t.restarts > 0) out.push({ key: 'restarts', words: FIGHT_END_RESTART_WORDS, count: t.restarts });
  return out;
}

/** Whose record is it? The local player's, and their partner's, count as the player's side. */
export interface FightEndSide { playerId: ActorId; partnerId: ActorId | null }

export class FightEndsStore {
  private snap: Readonly<FightEndTally> = EMPTY_FIGHT_ENDS;
  private readonly subs = new Set<() => void>();

  getSnapshot = (): Readonly<FightEndTally> => this.snap;
  subscribe = (fn: () => void): (() => void) => { this.subs.add(fn); return () => { this.subs.delete(fn); }; };

  /** One result record. Counted when the player's side cleared someone else, or when the player was put back in the ring. */
  note(r: FightResult, side: FightEndSide): void {
    const next = { ...this.snap };
    if (r.to === 'restart') {
      if (r.id !== side.playerId) return;
      next.restarts++;
    } else {
      if (r.id === side.playerId || r.id === side.partnerId) return;
      if (r.by === null || (r.by !== side.playerId && r.by !== side.partnerId)) return;
      next[r.how]++;
    }
    this.set(Object.freeze(next));
  }

  /** Start again from nothing (a view mounting). Says nothing when there is nothing to clear. */
  reset(): void { if (this.snap !== EMPTY_FIGHT_ENDS) this.set(EMPTY_FIGHT_ENDS); }

  private set(next: Readonly<FightEndTally>): void {
    this.snap = next;
    for (const fn of [...this.subs]) { try { fn(); } catch { /* a listener's bug is its own */ } }
  }
}

/** The page's one tally. */
export const fightEnds = new FightEndsStore();
