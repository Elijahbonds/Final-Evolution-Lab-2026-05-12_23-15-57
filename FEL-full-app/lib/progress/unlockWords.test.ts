// quality pass 5, item #49 (the code part): every look that can be earned or bought says how in plain words, and no look changes a stat.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SLOTS, WEARABLES, allWearablesForSlot } from '@/lib/closet/wearable-catalog';
import { ALL_SEASON_WEARABLES, GOLDEN_HOUR_REWARDS } from '@/lib/season/golden-hour';
import { ALL_EARNED_LOOKS, FRIENDS_LADDER, TRAINING_KIT } from '@/lib/rewards/earnedLooks';
import { LC_CLOSET_PRICES } from '@/lib/rewards/lcCloset';
import { UNLOCKABLES, UNLOCK_SOURCES, unlockCondition, unlockablesBySource } from './unlockWords';

describe('every unlockable shows its unlock condition in plain words', () => {
  it('every look the closet can hold is on the list exactly once, with a sentence', () => {
    const closet = SLOTS.flatMap((s) => allWearablesForSlot(s)).map((w) => w.itemId).sort();
    expect(UNLOCKABLES.map((u) => u.itemId).sort()).toEqual(closet);
    expect(new Set(closet).size).toBe(closet.length);
    expect(closet.length).toBe(WEARABLES.length + ALL_SEASON_WEARABLES.length + ALL_EARNED_LOOKS.length);
    for (const u of UNLOCKABLES) {
      expect(unlockCondition(u.itemId), u.itemId).toBe(u.how);
      expect(u.how, u.itemId).toMatch(/^[A-Z0-9].*\.$/);                       // a sentence
      expect(u.how.split(/\s+/).length, u.itemId).toBeLessThanOrEqual(24);      // short enough to read at a glance
      expect(u.how, u.itemId).not.toMatch(/[_{}<>]|undefined|NaN|null|TODO|\bLC\b|itemId/);   // no code, no shorthand
      expect(UNLOCK_SOURCES, u.itemId).toContain(u.source);
    }
    expect(unlockCondition('nope')).toBeNull();
  });
  it('the words carry the catalogue numbers: the coin price, the Lab Credits price, the weeks, the friends, the chapter, the tier', () => {
    for (const w of WEARABLES) expect(unlockCondition(w.itemId)).toBe(`Buy it in the closet for ${w.coinPrice} coins.`);
    for (const [id, lc] of Object.entries(LC_CLOSET_PRICES)) expect(unlockCondition(id)).toContain(`for ${lc} Lab Credits.`);
    for (const r of TRAINING_KIT) expect(unlockCondition(r.look.itemId)).toContain(`Train for ${r.weeks} week${r.weeks === 1 ? '' : 's'}.`);
    expect(unlockCondition(TRAINING_KIT[0].look.itemId)).toContain('3 training days between Monday and Sunday');
    for (const r of FRIENDS_LADDER) expect(unlockCondition(r.look.itemId)).toMatch(new RegExp(`^${r.friends} friends? you invited finish(es)? a first week of play\\.`));
    expect(unlockCondition('earned_ch01_wristband')).toBe('Finish Chapter 1 of the story. It cannot be bought.');
    expect(unlockCondition('earned_ch02_headband')).toBe('Finish Chapter 2 of the story. It cannot be bought.');
    GOLDEN_HOUR_REWARDS.forEach((row, i) => {
      for (const r of row.free) if (r.kind === 'cosmetic') expect(unlockCondition(r.id!)).toBe(`Reach tier ${i + 1} of the season track by playing. Free for everyone.`);
      for (const r of row.pro) if (r.kind === 'cosmetic') expect(unlockCondition(r.id!)).toBe(`Reach tier ${i + 1} of the season track by playing, with the season pass.`);
    });
  });
  it('only the coin shelf says buy; an earned look says it cannot be bought or how play earns it', () => {
    for (const u of UNLOCKABLES) {
      if (u.source === 'coins') expect(u.how).toMatch(/^Buy it/);
      else expect(u.how, u.itemId).not.toMatch(/\bbuy it\b|\bcoins?\b/i);
      if (u.source === 'training' || u.source === 'chapter' || u.source === 'friends') expect(u.how).toContain('It cannot be bought.');
    }
  });
  it('the closet list groups them by where they come from, nothing left out but the looks the owner has not named yet', () => {
    const groups = unlockablesBySource();
    expect(groups.flatMap((g) => g.items).length).toBe(UNLOCKABLES.filter((u) => !u.name.startsWith('[PLACEHOLDER]')).length);
    expect(JSON.stringify(groups)).not.toContain('PLACEHOLDER');
    expect(groups.map((g) => g.source)).toEqual(UNLOCK_SOURCES.filter((s) => UNLOCKABLES.some((u) => u.source === s && !u.name.startsWith('[PLACEHOLDER]'))));
    for (const g of groups) expect(g.title.length).toBeGreaterThan(0);
  });
});

describe('no unlockable changes stats', () => {
  const STAT_KEYS = /^(stat|stats|rating|ratings|boost|bonus|buff|speed|power|handle|shooting|finishing|defense|defence|xp|multiplier|score|attr|attrs|attributes|prq)$/i;
  it('a look is a name, a slot, a colour and a sentence: no field that could carry a stat', () => {
    for (const u of UNLOCKABLES) expect(Object.keys(u).sort(), u.itemId).toEqual(['accent', 'how', 'itemId', 'name', 'slot', 'source']);
    const raw: object[] = [...WEARABLES, ...ALL_SEASON_WEARABLES, ...ALL_EARNED_LOOKS];
    for (const w of raw) for (const k of Object.keys(w)) expect(k, JSON.stringify(w)).not.toMatch(STAT_KEYS);
    for (const w of raw) for (const v of Object.values(w)) expect(typeof v === 'string' || (typeof v === 'number' && Object.keys(w).includes('coinPrice'))).toBe(true);
  });
  it('no rule that sets a rating, a score, a grade or a payout reads what is worn or owned', () => {
    const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true })
      .flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.ts$/.test(e.name) && !/\.test\.ts$/.test(e.name) ? [join(dir, e.name)] : []));
    const rules = [
      'lib/babylon/hoops/ratings.ts', 'lib/creator/hoops/hoopsBuild.ts', 'lib/session-payout.ts', 'lib/arena-score-integrity.ts',
      'lib/progress/focusGrade.ts', 'lib/progress/challenges.ts', ...files('lib/performance-grade'),
    ];
    for (const f of rules) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).not.toMatch(/wearable-catalog|earnedLooks|lcCloset|golden-hour|ownedWearable|OwnedWearable|equipped\b/);
    }
  });
});
