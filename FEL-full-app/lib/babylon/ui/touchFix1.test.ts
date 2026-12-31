// lane/touch-fix-1: the 1v1 on a phone. GLASS counts when the shot is let go, a drift keeps its speed, the hints use the buttons' words.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { defenceHintShown } from '@/lib/ui/defenceHint';
import { hintFor, type HintState } from '../modes/onevoneRules';
import { touchHint } from './hudHints';
import { DriftPress } from './threesDeck';
import { CALLOUT_SPOT, calloutCss } from '../premium/juiceStyles';
import { PILL_GAP_PX, PILL_HALF_PX, PILL_SLOT_FULL_PX, uprightCalloutSpot, uprightPillSpot } from './uprightCallout';
import { LINE_SLOT_TOP } from '@/lib/ui/hudZones';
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

describe('the message on an upright phone: off the buttons, in the slot for lines', () => {
  // the real 1v1 / 3v3 page on a 390 x 844 phone: a stage 792 px tall, the deck's top button from 514 to 578 px down it
  const STAGE = 792, BUTTONS_TOP = 514;
  const box = (top: number): [number, number] => [(top / 100) * STAGE - PILL_HALF_PX, (top / 100) * STAGE + PILL_HALF_PX];
  it('the usual spot is on the top button; the new one is under the line slot at its fullest and far above the buttons, whatever the slot shows', () => {
    expect(PILL_SLOT_FULL_PX).toBeGreaterThan(parseFloat(LINE_SLOT_TOP) * 16 + 100);
    expect(box(CALLOUT_SPOT.top)[1]).toBeGreaterThan(BUTTONS_TOP);   // the fault
    const empty = uprightPillSpot(STAGE, null); expect(empty.left).toBe(50); expect(Math.round(box(empty.top)[0])).toBe(PILL_SLOT_FULL_PX + PILL_GAP_PX);
    for (const lines of [64, 150, PILL_SLOT_FULL_PX]) expect(uprightPillSpot(STAGE, lines)).toEqual(empty);   // a line that comes later cannot slide under it
    for (const lines of [null, 64, 200, 240]) { const [a, b] = box(uprightPillSpot(STAGE, lines).top); expect(a).toBeGreaterThan(lines ?? 0); expect(b).toBeLessThan(BUTTONS_TOP); }
    expect(calloutCss('#fff', empty)).toContain(`top:${empty.top}%`);
  });
  it('no screen, no deck: the usual spot; only 1v1 and 3v3 ask, and the 3v3 keeps its spot behind the play', () => {
    expect(uprightCalloutSpot(null)).toBeNull();
    expect(MODE).toContain('ctx.juice.calloutSpot = () => uprightCalloutSpot(');
    expect(src('lib/babylon/modes/ThreeVThreeMode.ts')).toContain('behind() ? CALLOUT_SPOT_BEHIND : uprightCalloutSpot(eng.getRenderingCanvas())');
    for (const f of ['DunkMode', 'DunkDuelMode', 'KarateEndlessMode', 'PhysicsArenaMode', 'ThreePointMode']) { let t = ''; try { t = src(`lib/babylon/modes/${f}.ts`); } catch { continue; } expect(t, f).not.toContain('uprightCallout'); }
  });
});
