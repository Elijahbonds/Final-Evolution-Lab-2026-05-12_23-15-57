/**
 * lib/progress/unlockWords.ts — quality pass 5, item #49 (the code part): EVERY LOOK THAT CAN BE EARNED OR BOUGHT SAYS HOW, in plain
 * words. (The art bar of #49 is Phase 2's and is not touched here.)
 *
 * One list of every unlockable look, built from the catalogues that already exist: the coin shelf (lib/closet/wearable-catalog.ts
 * WEARABLES), the season pass track (lib/season/golden-hour.ts), and the earned-only looks (lib/rewards/earnedLooks.ts: story
 * chapters, the friends ladder, the Training Kit, the Lab Credits shelf). Each row carries one sentence, `how`.
 *
 * LOOKS ONLY. A row is a name, a slot, a colour and a sentence. Nothing here carries or changes a rating, a score, a speed or a
 * payout, and no game rule reads what is worn (lib/progress/unlockWords.test.ts holds both).
 *
 * Pure. The numbers in the sentences are read from the catalogues, never typed here, so a changed price or rung changes its words.
 */
import { WEARABLES, wearableLabel, type WearableSlot } from '@/lib/closet/wearable-catalog';
import { GOLDEN_HOUR_REWARDS, ALL_SEASON_WEARABLES } from '@/lib/season/golden-hour';
import { CHAPTER_LOOKS, FRIENDS_LADDER, LC_CLOSET_LOOKS, TRAINING_KIT } from '@/lib/rewards/earnedLooks';
import { LC_CLOSET_PRICES } from '@/lib/rewards/lcCloset';
import { TRAINING_WEEK_DAYS } from '@/lib/training-day/core';

export type UnlockSource = 'coins' | 'seasonFree' | 'seasonPass' | 'chapter' | 'friends' | 'training' | 'labCredits';

export interface Unlockable {
  itemId: string;
  name: string;
  slot: WearableSlot;
  accent: string;
  source: UnlockSource;
  /** How it is earned, one plain sentence or two. */
  how: string;
}

export const UNLOCK_COPY = {
  title: 'How to earn each look',
  about: 'Looks change how you look. They never change how you play.',
  group: {
    coins: 'Coin shelf',
    seasonFree: 'Season track, free',
    seasonPass: 'Season track, with the season pass',
    chapter: 'Story',
    friends: 'Friends',
    training: 'Training Kit',
    labCredits: 'Lab Credits shelf',
  } as Readonly<Record<UnlockSource, string>>,
} as const;

export const UNLOCK_SOURCES: readonly UnlockSource[] = ['coins', 'labCredits', 'training', 'chapter', 'friends', 'seasonFree', 'seasonPass'];

const many = (n: number, one: string, more = `${one}s`): string => `${n} ${n === 1 ? one : more}`;

/** The season tier (1-based) each season cosmetic sits on, and its lane, read from the reward table itself. */
function seasonTiers(): Map<string, { tier: number; lane: 'free' | 'pro' }> {
  const out = new Map<string, { tier: number; lane: 'free' | 'pro' }>();
  GOLDEN_HOUR_REWARDS.forEach((row, i) => {
    for (const r of row.free) if (r.kind === 'cosmetic' && r.id) out.set(r.id, { tier: i + 1, lane: 'free' });
    for (const r of row.pro) if (r.kind === 'cosmetic' && r.id) out.set(r.id, { tier: i + 1, lane: 'pro' });
  });
  return out;
}

function build(): Unlockable[] {
  const out: Unlockable[] = [];
  for (const w of WEARABLES) {
    out.push({ itemId: w.itemId, name: wearableLabel(w), slot: w.slot, accent: w.accent, source: 'coins', how: `Buy it in the closet for ${many(w.coinPrice, 'coin')}.` });
  }
  for (const l of LC_CLOSET_LOOKS) {
    const lc = LC_CLOSET_PRICES[l.itemId];
    out.push({ itemId: l.itemId, name: l.name, slot: l.slot, accent: l.accent, source: 'labCredits', how: `Get it on the Lab Credits shelf for ${many(lc, 'Lab Credit')}. Lab Credits come from playing and are never sold.` });
  }
  for (const r of TRAINING_KIT) {
    out.push({ itemId: r.look.itemId, name: r.look.name, slot: r.look.slot, accent: r.look.accent, source: 'training', how: `Train for ${many(r.weeks, 'week')}. A training week is ${TRAINING_WEEK_DAYS} training days between Monday and Sunday. It cannot be bought.` });
  }
  for (const [chapter, l] of Object.entries(CHAPTER_LOOKS)) {
    const n = Number(chapter.replace(/\D/g, ''));
    out.push({ itemId: l.itemId, name: l.name, slot: l.slot, accent: l.accent, source: 'chapter', how: `Finish Chapter ${n} of the story. It cannot be bought.` });
  }
  for (const r of FRIENDS_LADDER) {
    out.push({ itemId: r.look.itemId, name: r.look.name, slot: r.look.slot, accent: r.look.accent, source: 'friends', how: `${many(r.friends, 'friend')} you invited ${r.friends === 1 ? 'finishes' : 'finish'} a first week of play. For adult accounts. It cannot be bought.` });
  }
  const tiers = seasonTiers();
  for (const w of ALL_SEASON_WEARABLES) {
    const t = tiers.get(w.itemId);
    if (!t) continue;
    out.push(t.lane === 'free'
      ? { itemId: w.itemId, name: w.name, slot: w.slot, accent: w.accent, source: 'seasonFree', how: `Reach tier ${t.tier} of the season track by playing. Free for everyone.` }
      : { itemId: w.itemId, name: w.name, slot: w.slot, accent: w.accent, source: 'seasonPass', how: `Reach tier ${t.tier} of the season track by playing, with the season pass.` });
  }
  return out;
}

/** Every look that can be earned or bought, each with how. */
export const UNLOCKABLES: readonly Unlockable[] = build();

const BY_ID = new Map(UNLOCKABLES.map((u) => [u.itemId, u]));

/** How a look is earned, or null for an id that is not an unlockable look. */
export function unlockCondition(itemId: string): string | null {
  return BY_ID.get(itemId)?.how ?? null;
}

/** The list in the closet's order: by where a look comes from. A look the owner has not named yet ([PLACEHOLDER] in its name) is left out until he does. */
export function unlockablesBySource(): { source: UnlockSource; title: string; items: Unlockable[] }[] {
  return UNLOCK_SOURCES
    .map((source) => ({ source, title: UNLOCK_COPY.group[source], items: UNLOCKABLES.filter((u) => u.source === source && !u.name.startsWith('[PLACEHOLDER]')) }))
    .filter((g) => g.items.length > 0);
}
