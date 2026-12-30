// lane/touch-2k (owner card v14, 2026-12-03): the hoops touch deck as drawn — the floating dribble zone, the sprint ring (no TURBO pad), the
// wider diamond and the 1v1 context slots — and every switch's 0 drawing the deck before. Dunk, 3-Point and the other decks: untouched.
// (The thumbs themselves — a landing, a second finger, a slot changing under a held thumb, the pass swipe — are measured in real Chromium
// with real multi-touch: scripts/probes/touch-2k/deck2k.mjs.)
import { afterEach, describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TouchOverlay } from './TouchOverlay';
import { oneVOneDeckOverrides, DRIBBLE_ZONE_RADIUS_PX } from './touch2k';
import type { InputBus } from '../core/InputBus';
import { setFeelUser, setFeelSession, setFeelOverride, resetFeelForTests } from '@/lib/feel-panel/feel';

const g = globalThis as unknown as Record<string, unknown>;
const saved = { window: g.window, navigator: Object.getOwnPropertyDescriptor(globalThis, 'navigator') };
afterEach(() => {
  resetFeelForTests(); g.window = saved.window;
  if (saved.navigator) Object.defineProperty(globalThis, 'navigator', saved.navigator); else delete g.navigator;
});
const deck = (modeId: string, w = 390, h = 844, deckCtx?: string) => {
  g.window = { innerWidth: w, innerHeight: h, matchMedia: () => ({ matches: true }), ontouchstart: null };
  Object.defineProperty(globalThis, 'navigator', { value: { maxTouchPoints: 5 }, configurable: true, writable: true });
  return renderToStaticMarkup(createElement(TouchOverlay, { bus: { emit: () => {}, gamepadActive: false } as unknown as InputBus, modeId, visible: true, overrides: deckCtx ? oneVOneDeckOverrides(deckCtx) : undefined }));
};
const off = (...ids: string[]) => { setFeelUser(true); setFeelSession(null); for (const id of ids) setFeelOverride(id, 0); };

describe('the hoops touch deck after lane/touch-2k', () => {
  for (const [w, h] of [[390, 844], [844, 390]] as const) {
    it(`${w}×${h}: 1v1 and 3v3 — the floating dribble zone, the move stick's sprint ring, the 176 px diamond, no TURBO pad`, () => {
      for (const m of ['onevone', 'threevthree']) {
        const html = deck(m, w, h);
        expect(html, m).toContain(`data-dribble-zone="${DRIBBLE_ZONE_RADIUS_PX}"`);
        expect(html, m).not.toContain('h-24 w-24 touch-none rounded-full');   // the fixed dribble stick is gone
        expect(html, m).toContain('data-sprint-ring="90"');
        expect(html, m).toContain('data-diamond="176"');
        expect(html, m).not.toContain('data-turbo-pad');
      }
    });
    it(`${w}×${h}: every other deck as before — Dunk, 3-Point, the Venice hub, tennis`, () => {
      for (const m of ['dunk', 'threepoint', 'venice_hub', 'tennis']) {
        const html = deck(m, w, h);
        expect(html, m).not.toContain('data-dribble-zone'); expect(html, m).not.toContain('data-sprint-ring');
        expect(html, m).toContain('data-diamond="148"');
      }
    });
  }
  it('each switch at 0 draws that part as before: the fixed dribble stick, the TURBO pad, the 148 px diamond', () => {
    off('touch.dribbleZone', 'touch.sprintRing', 'touch.wideDiamond');
    const html = deck('onevone');
    expect(html).not.toContain('data-dribble-zone'); expect(html).toContain('DRIBBLE');
    expect(html).toContain('data-turbo-pad'); expect(html).not.toContain('data-sprint-ring');
    expect(html).toContain('data-diamond="148"');
  });
  it('the 1v1 context: offence POST UP (a toggle) and SHOOT; defence STEAL, BLOCK, CHARGE and SIT DOWN; BOX OUT off the rim', () => {
    // the HOLD / TAP ON words stand under the name in the button since 2026-12-30 (touch.tagsInside 1): at 0 the name stands alone
    expect(deck('onevone', 390, 844, 'ball')).toContain('POST UP');
    off('touch.tagsInside');
    const ball = deck('onevone', 390, 844, 'ball');
    expect(ball).toContain('>POST UP</button>'); expect(ball).toContain('>SHOOT</button>'); expect(ball).toContain('data-latched="0"'); expect(ball).toContain('TAP ON');
    expect(ball).not.toContain('>BLOCK</button>'); expect(ball).not.toContain('>CHARGE</button>');
    const def = deck('onevone', 390, 844, 'def');
    for (const l of ['STEAL', 'BLOCK', 'CHARGE', 'SIT DOWN']) expect(def).toContain(`>${l}</button>`);
    expect(def).not.toContain('>SHOOT</button>');
    expect(deck('onevone', 390, 844, 'def-board')).toContain('>BOX OUT</button>');
    expect(deck('onevone', 390, 844, 'ball-glass')).toContain('>GLASS</button>');
  });
  it('the 3v3 PASS shows its swipe (↑ LOB, ↓ BOUNCE); with touch.passSwipe 0 it is the plain button', () => {
    expect(deck('threevthree')).toContain('↑ LOB'); expect(deck('threevthree')).toContain('↓ BOUNCE');
    off('touch.passSwipe');
    expect(deck('threevthree')).not.toContain('↑ LOB');
  });
});
