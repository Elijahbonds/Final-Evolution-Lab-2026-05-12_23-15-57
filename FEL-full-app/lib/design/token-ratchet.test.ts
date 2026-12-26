// THE TOKEN RATCHET (docs/QUALITY-PLAN.md Q2 and section 8). Colours go through the tokens (lib/design/tokens.ts, the
// fel-* classes); what is still written by hand is counted, saved in ./token-ratchet.json, and may only fall:
//   - the share of colour classes that are tokens may only rise;
//   - the hex literals, the arbitrary colour classes and the white/black alpha classes may each only fall, in total;
//   - no area (app/<section>, components/<folder>) may hold more hand-made colours than it did, and a new area starts at 0
//     arbitrary colours and hex.
// When a change LOWERS the numbers, save them: npx tsx scripts/probes/quality-audit/token-ratchet.ts --write
// When this fails after merging another lane, that lane added hand-made colours: move them to fel-* classes (an exact
// match only; never round a colour), or, if they have no token, bring the list to the owner. Do not raise the baseline to pass.
import { describe, expect, it } from 'vitest';
import { join } from 'node:path';
import baseline from './token-ratchet.json';
import { countTokens, rawColours, tokenInventory, tokenShare, type TokenCount } from './tokenRatchet';

const now = tokenInventory(join(__dirname, '..', '..'));
const was = baseline as { measured: string; total: TokenCount; areas: Record<string, TokenCount> };

describe('token ratchet: colours through the tokens, hand-made colours only fall', () => {
  it('the counter tells a token from a hand-made colour (controls)', () => {
    expect(countTokens('<p className="text-fel-dim bg-fel-bg border-fel-cyan/45">')).toEqual({ hex: 0, arbitrary: 0, alpha: 0, token: 3 });
    expect(countTokens('<p className="text-[#00E5FF] bg-white/5 border-black/40" style={{ color: \'#fff\' }}>')).toEqual({ hex: 2, arbitrary: 1, alpha: 2, token: 0 });
    expect(tokenShare({ hex: 0, arbitrary: 1, alpha: 2, token: 1 })).toBe(25);
  });

  // Q2, owner 2026-12-26 ("Yes, exact-match tokens"): the see-through scale (lib/design/tokens.ts SEE_THROUGH) is fel-*, so
  // its classes count as tokens BY THE SAME PATTERN as before; the counter's definition did not change. A white / black
  // alpha written by hand still counts as hand-made, whether or not a step exists for it.
  it('a see-through token is a token; a white / black alpha written by hand is still hand-made (controls)', () => {
    expect(countTokens('<p className="text-fel-white-60 bg-fel-wash-5 border-fel-wire-10 hover:bg-fel-backdrop-60">')).toEqual({ hex: 0, arbitrary: 0, alpha: 0, token: 4 });
    expect(countTokens('<p className="text-white/60 bg-white/5 border-white/10 hover:bg-black/60">')).toEqual({ hex: 0, arbitrary: 0, alpha: 4, token: 0 });
    expect(countTokens('<p className="text-white/45 border-white/12 bg-black/85">')).toEqual({ hex: 0, arbitrary: 0, alpha: 3, token: 0 });   // no step: stays hand-made
  });

  it('the token share may only rise (13.2 % at the audit, 23.8 % after the exact hex matches, 69.5 % after the see-through scale, all 2026-12-26)', () => {
    expect(tokenShare(now.total)).toBeGreaterThanOrEqual(tokenShare(was.total) - 1e-9);
    expect(tokenShare(was.total)).toBeGreaterThan(69);
  });

  it('hex literals, arbitrary colour classes and white/black alpha classes may each only fall', () => {
    expect(now.total.hex, 'hex colour literals').toBeLessThanOrEqual(was.total.hex);
    expect(now.total.arbitrary, 'arbitrary colour classes').toBeLessThanOrEqual(was.total.arbitrary);
    expect(now.total.alpha, 'white/black alpha classes').toBeLessThanOrEqual(was.total.alpha);
  });

  it('no area holds more hand-made colours than it did; a new area brings no hex and no arbitrary colour', () => {
    const worse: string[] = [];
    for (const [area, c] of Object.entries(now.areas)) {
      const w = was.areas[area];
      if (!w) { if (c.hex + c.arbitrary > 0) worse.push(`${area} (new): ${c.hex + c.arbitrary} hex / arbitrary colours`); continue; }
      if (rawColours(c) > rawColours(w)) worse.push(`${area}: ${rawColours(w)} -> ${rawColours(c)}`);
    }
    expect(worse).toEqual([]);
  });

  it('the saved baseline is never above the 2026-12-26 measurement', () => {
    expect(was.total.hex).toBeLessThanOrEqual(3461);
    expect(was.total.arbitrary).toBeLessThanOrEqual(1482);
    expect(was.total.alpha).toBeLessThanOrEqual(1295);   // 5448 before the see-through scale (owner 2026-12-26)
  });
});
