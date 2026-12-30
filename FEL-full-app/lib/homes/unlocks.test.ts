// lane/homes-cities (homes.unlocks, 1): a bigger home comes from the story or from training, never from coins
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NEEDS, earned, mayHave, type Bigger } from './unlocks';
import { HOMES_UNLOCKS } from './knobs';

describe('earning a bigger home', () => {
  it('ships switched on (the owner\'s yes, 2026-12-29)', () => { expect(HOMES_UNLOCKS).toBe(1); });
  it('a chapter is enough, training weeks are enough, and neither is not', () => {
    for (const w of Object.keys(NEEDS) as Bigger[]) {
      expect(earned(w, { flags: { [`chapter.ch0${NEEDS[w].chapter}.done`]: true }, weeks: null }).open).toBe(true); expect(earned(w, { flags: null, weeks: NEEDS[w].weeks }).open).toBe(true);
      expect(earned(w, { flags: {}, weeks: NEEDS[w].weeks - 1 })).toMatchObject({ open: false }); expect(earned(w, { flags: null, weeks: null }).open).toBe(false);
    }
    expect(earned('upstairs', { flags: {}, weeks: 1 }).line).toBe('A second floor: finish chapter 1 of the story, or train one more week.');
    expect(earned('upstairs', { flags: {}, weeks: NaN }).open).toBe(false);
  });
  it('off, everything is open; on, what you already have stays open', () => { const no = { flags: null, weeks: null }; expect(mayHave('upstairs', no, false, false).open).toBe(true); expect(mayHave('upstairs', no, true, true).open).toBe(true); expect(mayHave('upstairs', no, true, false).open).toBe(false); });
  it('knows nothing of coins or prices, and never says so', () => { const code = fs.readFileSync('lib/homes/unlocks.ts', 'utf8').split('*/').slice(1).join(''); expect(code).not.toMatch(/coin|price|cost|buy|wallet|shop/i); });
});
