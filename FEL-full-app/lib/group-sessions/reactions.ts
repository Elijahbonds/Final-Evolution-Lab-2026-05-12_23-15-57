// lib/group-sessions/reactions.ts — GROUP-SESSIONS (2026-12-26): the only things anyone can SAY in a session.
//
// A FIXED LIST, sent as a key. Nothing typed travels: the wire carries the key and each screen looks the words up, so an
// unknown key shows nothing (the 1-to-1 sessions' rule for cues, lib/coach/live/movements.ts). That is what lets a crew
// with someone under 18 in it exist at all (plan, section 11).
//
// NO NEW WORDS HERE. The shout-outs are the squads' own reactions (lib/groups/types.ts REACTIONS, an owner call of
// 2026-10-25): Fire, Clap, Strong, Hundred, GOAT. The owner's own shout-outs are his to add to that list.
import { REACTIONS, type ReactionKey } from '@/lib/groups/types';

export type ShoutKey = ReactionKey;
export const SHOUT_KEYS = Object.keys(REACTIONS) as ShoutKey[];

export const isShoutKey = (v: unknown): v is ShoutKey => typeof v === 'string' && Object.prototype.hasOwnProperty.call(REACTIONS, v);

export function shoutWords(key: unknown): { glyph: string; label: string } | null {
  return isShoutKey(key) ? REACTIONS[key] : null;
}

/** A person may send this many shout-outs in SHOUT_WINDOW_MS (the party's quick-chat rate, partyRules RATE.quick). */
export const SHOUT_BURST = 8;
export const SHOUT_WINDOW_MS = 10_000;

export interface ShoutBucket { tokens: number; at: number }
export const freshShoutBucket = (now: number): ShoutBucket => ({ tokens: SHOUT_BURST, at: now });
/** Take one. Refills first; mutates the bucket it is handed. */
export function takeShout(b: ShoutBucket, now: number): boolean {
  b.tokens = Math.min(SHOUT_BURST, b.tokens + (Math.max(0, now - b.at) / SHOUT_WINDOW_MS) * SHOUT_BURST);
  b.at = now;
  if (b.tokens < 1) return false;
  b.tokens -= 1;
  return true;
}
