// The Lab Credits shelf's sentence after a look becomes yours says what the player can now do (closet.wearEarned).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { lcBoughtNote } from './lc-closet-shelf';

describe('the Lab Credits shelf copy', () => {
  it('points at the Wearables tab when earned looks are listed there, and keeps the old sentence when they are not', () => {
    expect(lcBoughtNote(true)).toMatch(/Wearables tab/);
    expect(lcBoughtNote(true)).toMatch(/Earned/);
    expect(lcBoughtNote(false)).toBe('Yours. Open your gear above to wear it (reload the closet if it is not there yet).');
  });
  it('keeps the owner\'s rule on the shelf: never sold for coins or money', () => {
    expect(readFileSync('components/rewards/lc-closet-shelf.tsx', 'utf8')).toMatch(/Never sold for coins or money/);
  });
});
