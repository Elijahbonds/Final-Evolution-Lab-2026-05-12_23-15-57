// lane/touch-fix-1: the 1v1 on a phone. GLASS counts when the shot is let go, a drift keeps its speed, the hints use the buttons' words.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { defenceHintShown } from '@/lib/ui/defenceHint';
import { hintFor, type HintState } from '../modes/onevoneRules';
import { touchHint } from './hudHints';
import { DriftPress } from './threesDeck';
import { oneVOneDeckFor, oneVOneDeckOverrides, oneVOneDeckSlots, slotSig, type OneVOneDeck } from './touch2k';

afterEach(() => resetFeelForTests());
const src = (p: string): string => readFileSync(path.join(process.cwd(), p), 'utf8');
const MODE = src('lib/babylon/modes/OneVOneMode.ts');

describe('1v1 GLASS on a phone', () => {
  it('the button stays through the shot: the mode does not ask whether a shot is on, because the glass is read when it is let go', () => {
    const read = /deck: oneVOneDeckFor\(\{[^\n]*\}\) \}\);/.exec(MODE)?.[0] ?? '';
    expect(read).toContain('carrying && !dunking && inBankBand(me.root.position, RIM_FLOOR, BOARD_NORMAL)');
    expect(read).not.toMatch(/shooting|gather|finish/);
    // the read at the release is the one a controller's R1 is read by, in the same band
    expect(MODE).toContain('if (!banked && meSlot.intent.glass && inBankBand(me.root.position, RIM_FLOOR, BOARD_NORMAL)) banked = bankPoint(');
  });
  it('the same slot before and during the shot, so the toggle is not let go; the ball in the air lets it go', () => {
    const during = oneVOneDeckFor({ mine: true, board: false, glass: true });
    expect(slotSig(oneVOneDeckSlots(during).B)).toBe(slotSig(oneVOneDeckSlots('ball-glass').B));
    expect(slotSig(oneVOneDeckSlots(oneVOneDeckFor({ mine: true, board: true, glass: false })).B)).not.toBe(slotSig(oneVOneDeckSlots('ball-glass').B));
  });
});

describe('1v1 drift', () => {
  it('the press that made the drift does not plant, and is read every frame; the next press plants', () => {
    expect(MODE).toMatch(/kin\.drifts\+\+; driftPress\.drifted\(\);/);
    expect(MODE).toMatch(/const mayPlant = driftPress\.mayPlant\(!!meSlot\.intent\.brace, true\);[^\n]*\n\s*const plant = mayPlant && !!meSlot\.intent\.brace && carrying/);
    expect(MODE).toMatch(/meSlot\.poll\(dt\);\n\s*driftPress\.mayPlant\(!!meSlot\.intent\.brace, true\);/);
    const p = new DriftPress(); p.drifted();
    expect(p.mayPlant(true, true)).toBe(false); expect(p.mayPlant(false, true)).toBe(true); expect(p.mayPlant(true, true)).toBe(true);
  });
  it('POST UP switches itself off after a drift: a new identity for that slot, and for no other', () => {
    for (const d of ['ball', 'ball-glass'] as OneVOneDeck[]) {
      const a = oneVOneDeckSlots(d, 3), b = oneVOneDeckSlots(d, 4);
      expect(slotSig(a.A)).not.toBe(slotSig(b.A));
      for (const k of ['B', 'X', 'Y'] as const) expect(slotSig(a[k])).toBe(slotSig(b[k]));
    }
    expect(slotSig(oneVOneDeckSlots('def', 3).A)).toBe(slotSig(oneVOneDeckSlots('def', 4).A));   // SIT DOWN stays on
    expect(slotSig(oneVOneDeckOverrides('ball', 2)!.A)).toBe(slotSig(oneVOneDeckSlots('ball', 2).A));
    expect(MODE).toContain("'deck', 'deckRev']"); expect(MODE).toContain('deckRev: kin.drifts');
    expect(src('components/games/basketball-babylon.tsx')).toContain('oneVOneDeckOverrides(hud.deck, hud.deckRev)');
  });
});

describe('1v1 hints on a phone', () => {
  const DEF: HintState = { possession: 'defense', defPhase: 'live', loose: false, gathering: false } as unknown as HintState;
  it('on defense the hint says STEAL, the button\'s own word, with the long line and with the short one', () => {
    const line = hintFor(DEF);
    expect(line).toContain('SQUARE (L) STEAL');
    for (const short of [true, false]) { const t = touchHint(defenceHintShown(line, short), 'onevone'); expect(t).toContain('STEAL ON THE CROSSOVER'); expect(t).not.toContain('SHOOT'); }
    expect(oneVOneDeckSlots('def').X.label).toBe('STEAL');
  });
  it('with the deck that does not change the button does say SHOOT, and so does the hint; the 3v3 is as it was', () => {
    setFeelUser(true); setFeelSession(null); setFeelOverride('touch.deckContext', 0);
    expect(touchHint(hintFor(DEF), 'onevone')).toContain('SHOOT = STEAL ON THE CROSSOVER');
    resetFeelForTests();
    expect(touchHint('SQUARE (L) SHOOT', 'onevone')).toBe('SHOOT');
  });
});
