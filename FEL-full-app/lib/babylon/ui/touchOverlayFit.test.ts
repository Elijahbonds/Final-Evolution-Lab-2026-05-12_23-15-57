// QA P1-10 (2026-09-27): "controls are clipped in Threes and Venice Lines". The deck is positioned inside the mode's 16:10
// stage, which clips (overflow hidden) and is laid out by GameShell: on a 390 × 844 phone the stage is 374 × 234 below the
// 56 px header and the 12 px pad; sideways (844 × 390, full bleed) it is 844 × 527 from the top; on a 1280 × 720 desktop it
// is 1168 × 730 under the header. The right column is 306 px tall with a boost pill (Venice Lines: the pill, the diamond,
// the stick and two 8 px gaps) and 252 without (Threes). fitDeck lifts and scales each column into what is visible.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fitDeck, DEAD_L_STICK } from './TouchOverlay';

const MARGIN = 12;
const VIEWS = [
  { name: '390×844 (portrait)', vh: 844, stage: { top: 68, bottom: 68 + 234 } },
  { name: '844×390 (sideways, full bleed)', vh: 390, stage: { top: 0, bottom: 527.5 } },
  { name: '1280×720 (desktop)', vh: 720, stage: { top: 68, bottom: 68 + 730 } },
  { name: '1280×720, scrolled 200 px', vh: 720, stage: { top: -132, bottom: 598 } },
];
const COLUMNS = { 'Venice Lines right (boost)': 306, 'Threes right': 252, left: 176 };

describe('fitDeck: every control lies inside the visible stage and the viewport', () => {
  for (const v of VIEWS) for (const [col, h] of Object.entries(COLUMNS)) {
    it(`${v.name} · ${col}`, () => {
      const { lift, scale } = fitDeck(v.stage, v.vh, h, MARGIN);
      const bottom = v.stage.bottom - lift - MARGIN;          // the column's bottom edge, in viewport px
      const top = bottom - h * scale;                           // scaled from its bottom corner
      expect(bottom).toBeLessThanOrEqual(Math.min(v.stage.bottom, v.vh));
      expect(top).toBeGreaterThanOrEqual(Math.max(v.stage.top, 0));
      expect(top).toBeGreaterThanOrEqual(0);
      expect(bottom).toBeLessThanOrEqual(v.vh);
      expect(scale).toBeGreaterThan(0.6);                       // still thumb-sized: a 64 px button stays ≥ 38 px
    });
  }

  it('a stage with room keeps the deck at full size and where it was', () => {
    expect(fitDeck({ top: 0, bottom: 700 }, 900, 306)).toEqual({ lift: 0, scale: 1 });
  });

  it('both columns are placed through the fit (the safe-area insets still apply under it)', () => {
    const src = readFileSync(path.resolve(__dirname, 'TouchOverlay.tsx'), 'utf8');
    // the release's console-view layouts (2026-10-06): the compact (sideways phone) columns go through the same fit, on top
    // of their own COMPACT_SCALE
    // test changed (lane/touch-2k, owner card v14 #4: a left-handed mirror): the columns now take their side from the player's setting —
    // the same SAFE_* / COMPACT_* placements through the same fit, swapped when mirrored. Pinned: the placements, and what each side is.
    expect(src).toContain("style={lifted(compact ? CMP_L : SIDE_L, cs * fit.l, ORG_L)}");
    expect(src).toContain("style={lifted(SIDE_R, fit.r, ORG_R)}");
    expect(src).toContain("style={lifted(CMP_R, cs * fit.r, ORG_R)}");
    expect(src).toContain("const SIDE_L = mir ? { ...SAFE_RIGHT, left: 'auto' } : SAFE_LEFT, SIDE_R = mir ? { ...SAFE_LEFT, right: 'auto' } : SAFE_RIGHT;");
    expect(src).toContain("const CMP_L = mir ? { ...COMPACT_RIGHT, left: 'auto' } : COMPACT_LEFT, CMP_R = mir ? { ...COMPACT_LEFT, right: 'auto' } : COMPACT_RIGHT;");
    expect(src).toContain("const ORG_L = mir ? 'bottom right' : 'bottom left', ORG_R = mir ? 'bottom left' : 'bottom right';");
    expect(src).toContain('bottom: `calc(max(0.75rem, env(safe-area-inset-bottom)) + ${fit.lift}px)`');
  });
});

// gameplay-clean (2026-10-28): the deck draws the inert ring, not a live MOVE stick, only where the mode's file reads no left stick
describe('a dead left stick is drawn dead', () => {
  const FILE: Record<string, string> = { baseball: 'BaseballInningsMode.ts', sprint: 'SprintMode.ts', brainbrawl: 'BrainBrawlMode.ts', who_scene_it: 'WhoSceneItMode.ts' };
  it('every listed mode reads no LEFT stick', () => {
    for (const m of DEAD_L_STICK) {
      expect(FILE[m], m).toBeTruthy();
      const src = readFileSync(path.join(__dirname, '../modes', FILE[m]), 'utf8');
      const reads = src.match(/t === 'stick'[^\n]*/g) ?? [];
      expect(reads.filter((l) => !/side === 'R'/.test(l)), m).toEqual([]);   // the sprint's one stick read is the R look
    }
  });
});
