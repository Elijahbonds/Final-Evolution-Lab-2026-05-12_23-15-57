// lane/touch-words: every mode's CONTROLS list on a touch screen, in the deck's words. No pad button, stick or key in any of them; a pad and
// the keys keep theirs; the locked modes keep their touch lists exactly as they were.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { controlsSheet, moveLines } from '../../ui/controlsScreen';
import { sheetFor } from '../adventure/host/moveSheet';
import { ENABLED_BABYLON_MODES, MODES } from '../modes/registry';
import { BOOST_MODES, MODE_VERBS } from './modeVerbs';
import { PANEL_LINES, PANEL_MAX_CHARS, PANEL_MAX_LINES } from './panelLines';
import { staticControlsFor } from './staticControls';
import { TOUCH_LINES } from './touchPanelLines';

const LOCKED = new Set(['dunk', 'dunkduel', 'karate', ...Object.keys(MODE_VERBS).filter((m) => m.startsWith('physics_arena'))]);
const ALL = [...new Set([...ENABLED_BABYLON_MODES, ...Object.keys(MODES), ...Object.keys(MODE_VERBS)])];
const OPEN = ALL.filter((m) => !LOCKED.has(m));

/** What a controller or a keyboard has and a touch screen does not. The quizzes' A–D are what their deck prints. */
const PAD_OR_KEY = /\b(R1|R2|R3|L1|L2|L3|RB|LB|RT|LT|SELECT|START|SQUARE|TRIANGLE|CIRCLE|CROSS|SHIFT|SPACE|ESC|ENTER|WASD|PCI)\b/;
const PAD_OR_KEY_ANY_CASE = /\b(d-pad|r-stick|l-stick|stick|arrows|controller|keyboard|gamepad)\b/i;
const LETTER = /\b[ABXYJKI]\b/;
const PRINTS_LETTERS = new Set(['who_scene_it', 'brainbrawl']);
const padWord = (mode: string, text: string): string | null => {
  const own = MODE_VERBS[mode]?.buttons.some((b) => b.label === 'PAD');
  const t = text.replace(/\b(LEFT|RIGHT) PAD\b/g, '');
  return PAD_OR_KEY.exec(t)?.[0] ?? PAD_OR_KEY_ANY_CASE.exec(t)?.[0] ?? (PRINTS_LETTERS.has(mode) ? null : LETTER.exec(t)?.[0]) ?? (own ? null : /\bpad\b/i.exec(t)?.[0]) ?? null;
};

/** The control line each /play host is built with (makeTimingHost / makeBoardHost `hint`), by mode. */
const HOST_HINT: Record<string, string> = {};
const play = path.join(__dirname, '../../../app/play');
for (const d of readdirSync(play)) {
  const f = path.join(play, d, '_components/loader.tsx');
  if (!existsSync(f)) continue;
  for (const m of readFileSync(f, 'utf8').matchAll(/modeKey: '([a-z_]+)'.*?hint: '([^']+)'/g)) HOST_HINT[m[1]] = m[2].replace(/\\u00b7/g, '·');
}

describe('the touch list, every mode', () => {
  it('names no controller button, stick or key: rows and lines, with and without the body', () => {
    expect(OPEN.length).toBeGreaterThan(30);
    expect(Object.keys(HOST_HINT).length).toBeGreaterThanOrEqual(10);
    const bad: string[] = [];
    for (const m of OPEN) for (const body of [false, true]) {
      const s = controlsSheet(m, 'touch', { body, fallback: HOST_HINT[m] });
      for (const t of [...s.rows.flatMap((r) => [r.input, r.action]), ...s.lines]) { const w = padWord(m, t); if (w) bad.push(`${m}${body ? ' (body)' : ''}: "${t}" says ${w}`); }
    }
    expect(bad).toEqual([]);
  });

  it('control: the same check does see them in the pad\'s and the keys\' lists', () => {
    const seen = (d: 'pad' | 'keys'): number => OPEN.filter((m) => { const s = controlsSheet(m, d, { fallback: HOST_HINT[m] }); return [...s.rows.map((r) => r.input), ...s.lines].some((t) => padWord(m, t)); }).length;
    expect(seen('pad')).toBe(OPEN.length);
    expect(seen('keys')).toBe(OPEN.length);
  });

  it('the Adventure\'s own list too', () => {
    for (const drive of [false, true]) for (const r of sheetFor('touch', drive)) expect(padWord('adventure', r.touch), `${r.name}: ${r.touch}`).toBeNull();
  });

  it('a mode with a list keeps its words on touch: no list came out empty', () => {
    for (const m of OPEN) if (controlsSheet(m, 'pad', { fallback: HOST_HINT[m] }).lines.length) expect(controlsSheet(m, 'touch', { fallback: HOST_HINT[m] }).lines.length, m).toBeGreaterThan(0);
  });
});

describe('the touch lines', () => {
  it('fit the panel: a real mode, at most 8 lines, each one row of a sideways phone', () => {
    for (const [m, t] of Object.entries(TOUCH_LINES)) {
      expect(MODES[m], m).toBeDefined();
      expect(t.lines.length, m).toBeLessThanOrEqual(PANEL_MAX_LINES);
      for (const l of t.lines) expect(l.length, `${m}: ${l}`).toBeLessThanOrEqual(PANEL_MAX_CHARS);
    }
  });

  it('a button they name is one this mode\'s deck draws', () => {
    const every = new Set(Object.values(MODE_VERBS).flatMap((c) => c.buttons.map((b) => b.label)).filter((l) => l.length > 1));
    // words that are a button in another mode and only a word here
    const WORDS: Record<string, string[]> = { duel: ['GUARD'], golf: ['POWER'], mixedcombat: ['POWER'], bigair: ['AIR'] };
    const bad: string[] = [];
    for (const [m, t] of Object.entries(TOUCH_LINES)) {
      const mine = new Set([...MODE_VERBS[m].buttons.flatMap((b) => [b.label, ...b.label.split(/[ /]+/)]), ...(BOOST_MODES.has(m) ? ['BOOST'] : []), ...(WORDS[m] ?? [])]);
      for (const l of t.lines) for (const w of l.replace(/\b(LEFT|RIGHT) PAD\b/g, '').match(/[A-Z]{2,}/g) ?? []) if (every.has(w) && !mine.has(w)) bad.push(`${m}: ${w} in "${l}"`);
    }
    expect(bad).toEqual([]);
  });

  it('a trick the deck cannot throw is not listed (the Y slot of the snow and the surf sends the right trigger)', () => {
    expect(moveLines('surf', 'touch')).toEqual([moveLines('surf', 'pad')[0].replace(/^B:/, 'CUTBACK:')]);
    expect(moveLines('snowboard_slalom', 'touch').map((l) => l.split(':')[0])).toEqual(['SPIN', 'GRAB']);
    expect(moveLines('surf', 'pad')).toHaveLength(2);
  });
});

describe('what did not change', () => {
  it('a pad and the keys keep their own words', () => {
    for (const m of Object.keys(TOUCH_LINES)) for (const d of ['pad', 'keys'] as const) {
      const own = PANEL_LINES[m]?.lines;
      if (own) expect(controlsSheet(m, d).lines.slice(-own.length), `${m} ${d}`).toEqual([...own]);
      else expect(controlsSheet(m, d, { fallback: HOST_HINT[m] }).lines.length, m).toBeGreaterThan(staticControlsFor(m).length ? 0 : 1);
    }
  });

  it('the locked modes keep their touch lists exactly', () => {
    for (const m of LOCKED) expect(TOUCH_LINES[m], m).toBeUndefined();
    const flat = (m: string): string[] => { const s = controlsSheet(m, 'touch'); return [...s.rows.map((r) => `${r.input}=${r.action}`), ...s.lines]; };
    expect(flat('dunk')).toEqual(['LEFT PAD=MOVE', 'TAP=SLAM', 'TAP=STYLE', 'TAP=PROP', 'HOLD=RUN', 'STICK ▶ + STYLE=LAST STEPS: 360', 'STYLE ALONE=ON THE RUN: KICK-UP', 'RIGHT PAD=LOOK', '❚❚=PAUSE',
      'HOLD to run', 'tap JUMP at the line', 'press to flush']);
    expect(flat('dunkduel')).toEqual(['LEFT PAD=MOVE', 'TAP=SLAM', 'TAP=STYLE', 'TAP=PROP', 'HOLD=RUN', 'RIGHT PAD=LOOK', '❚❚=PAUSE', ...PANEL_LINES.dunkduel.lines]);
    expect(flat('karate')).toEqual(['LEFT PAD=MOVE', 'TAP=JAB', 'TAP=KICK', 'TAP=DASH', 'TAP=HEAVY', 'HOLD DASH=GUARD', 'RIGHT PAD=LOOK', '❚❚=PAUSE', ...PANEL_LINES.karate.lines]);
    expect(flat('physics_arena')).toEqual(['LEFT PAD=MOVE', 'TAP=JUMP', 'TAP=PASS', 'HOLD=SHOOT', 'TAP=REACH', 'RIGHT PAD=LOOK', '❚❚=PAUSE']);
  });
});
