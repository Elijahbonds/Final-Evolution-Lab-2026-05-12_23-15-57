// lane/pause-glass: on a touch screen the 1v1 and 3v3 lists name what the deck draws, and only moves the deck can send.
import { afterEach, describe, expect, it } from 'vitest';
import { controlsSheet } from '../../ui/controlsScreen';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { MODE_VERBS } from './modeVerbs';
import { oneVOneDeckSlots, type OneVOneDeck } from './touch2k';
import { threesDeckSlots, type ThreesDeck } from './threesDeck';
import { CONTROLS_DEFENCE, CONTROLS_OFFENCE } from '../modes/onevoneRules';

const MODES = ['onevone', 'threevthree'] as const;
const text = (m: string): string => controlsSheet(m, 'touch').lines.join('\n');
/** Pad buttons and keys: none is on a touch screen. */
const PAD_WORDS = /\b(R1|R2|L1|L2|RB|LB|RT|LT|SQUARE|TRIANGLE|CIRCLE|CROSS|SHIFT|ESC|STICK|BOTTOM BUTTON)\b|\([A-Z]\)|\bstick\b/;
/** The names the deck draws, over the whole of a possession. */
const drawn = (m: (typeof MODES)[number]): Set<string> => {
  const s = new Set(MODE_VERBS[m].buttons.map((b) => b.label).filter(Boolean));
  if (m === 'onevone') for (const d of ['ball', 'ball-glass', 'def', 'ball-board', 'def-board'] as OneVOneDeck[]) for (const b of Object.values(oneVOneDeckSlots(d))) if (b.label) s.add(b.label);
  // test changed (lane/touch-fix-1): hoops.threesDeck ships at 1, so the 3v3's names are its changing deck's too
  if (m === 'threevthree') for (const d of ['ball', 'ball-glass', 'mate', 'def', 'ball-board', 'def-board'] as ThreesDeck[]) for (const b of Object.values(threesDeckSlots(d))) if (b.label) s.add(b.label);
  return s;
};

afterEach(() => resetFeelForTests());

describe('the touch lists', () => {
  it('name no pad button, key or stick', () => {
    for (const m of MODES) for (const l of controlsSheet(m, 'touch').lines) expect(l, m).not.toMatch(PAD_WORDS);
    expect(CONTROLS_OFFENCE).toMatch(PAD_WORDS);   // control: the check does see them in the pad's list
  });
  it('a line that opens with a button names one the deck draws', () => {
    const NOT_BUTTONS = new Set(['SPRINT', 'AT THE RIM', 'ESCAPES', 'RIGHT PAD']);
    for (const m of MODES) {
      const has = drawn(m); let n = 0;
      for (const l of controlsSheet(m, 'touch').lines) {
        const head = /^([A-Z][A-Z !]*):/.exec(l)?.[1];
        if (head && !NOT_BUTTONS.has(head)) { n++; expect(has.has(head), `${m}: ${head}`).toBe(true); }
      }
      expect(n, m).toBeGreaterThanOrEqual(6);
    }
  });
  // test changed (lane/touch-fix-1): the owner turned the 3v3 buttons on, so the list names them; with the switch back at 0 it leaves them out
  it('the 3v3 names its post, sit down, box out and pass fake; with hoops.threesDeck at 0 it leaves them out', () => {
    expect(text('threevthree')).toMatch(/swipe sideways = FAKE[\s\S]*POST UP: tap[\s\S]*SIT DOWN: tap[\s\S]*BOX OUT: hold/);
    setFeelUser(true); setFeelSession(null); setFeelOverride('hoops.threesDeck', 0);
    expect(text('threevthree')).not.toMatch(/POST|SIT DOWN|BOX OUT|FAKE/);
    expect(text('onevone')).toMatch(/POST UP: tap[\s\S]*SIT DOWN: tap[\s\S]*BOX OUT: hold/);
  });
  it('follow the deck\'s switches: no context deck, no post line; no sprint ring, the TURBO pad; no swipe, no lob', () => {
    setFeelUser(true); setFeelSession(null);
    setFeelOverride('touch.deckContext', 0); setFeelOverride('touch.sprintRing', 0); setFeelOverride('touch.passSwipe', 0);
    expect(text('onevone')).not.toMatch(/POST UP|SIT DOWN|BOX OUT|STEAL:/);
    expect(text('onevone')).toMatch(/SPRINT: hold TURBO/);
    expect(text('threevthree')).not.toMatch(/LOB|BOUNCE/);
  });
  it('a pad and the keys keep the rules file\'s list, word for word', () => {
    for (const d of ['pad', 'keys'] as const) {
      const s = controlsSheet('onevone', d);
      expect(s.lines.join(' · ')).toBe(`${CONTROLS_OFFENCE} · ${CONTROLS_DEFENCE}`);
    }
  });
});
