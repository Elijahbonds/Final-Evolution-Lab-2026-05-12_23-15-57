// The runway has to teach its own moves (owner, 2026-09-16: "teach them on the runway").
//
// Every runway trick is a bare face button thrown while the RUN trigger is held. Nothing on screen has ever said so,
// and this pass added three more of them — the kick-up, the back handspring, the backflip. A move a player cannot find
// is a move that is not in the game, so the hold-run hint is built from RUNWAY_TRICKS itself and these tests are the
// thing that fails when a trick is added without a name to teach it by.
import { describe, expect, it } from 'vitest';
import { buttonMap } from '../../creator/cardSlot';
import { touchHint } from '../ui/hudHints';
import { PANEL_MAX_CHARS } from '../ui/panelLines';
import { SCOOP_SHEET_ROWS, SCOOP_TEACH, SCOOP_TIP, stickCallsRight, WHOLE_DUNK_ON, WHOLE_SCOOP_ON, WHOLE_SHEET_ROW, WHOLE_TEACH, WHOLE_TIP } from './DunkAssist';
import { RUNWAY_TRICKS, runwayTrickFor, runwayTeachLine, RUN_COMMIT_TEACH, STANDING_ONLY } from './DunkSystem';

const running = { distToLine: 8, speed: 6, ballThrown: false };

describe('the runway teaching line', () => {
  it('names every trick a PLAYER can throw — the button, and the direction when it takes one', () => {
    const line = runwayTeachLine(running);
    for (const t of RUNWAY_TRICKS) {
      if (!t.teach || STANDING_ONLY.has(t.id)) continue;
      expect(line).toContain(t.teach);
      expect(line).toContain(`${t.btn}${t.dir ? `+${t.dir.toUpperCase()}` : ''} ${t.teach}`);
    }
  });

  it('every trick either teaches itself or is thrown by a PROP — nothing is silently undiscoverable', () => {
    const propThrown = new Set(['offglass', 'bounce']);   // the prop ring picks these; the player never presses for them
    for (const t of RUNWAY_TRICKS) expect(t.teach != null || propThrown.has(t.id)).toBe(true);
  });

  it('DUNK MOTION phase 8: on the run Y is the attempt (the J bends in) — taught until it is used; the self-lob is a standing throw', () => {
    expect(runwayTeachLine(running)).toContain(`Y ${RUN_COMMIT_TEACH}`);
    expect(runwayTeachLine({ ...running, committed: true })).not.toContain(RUN_COMMIT_TEACH);
    expect(runwayTeachLine(running)).not.toContain('Y LOB');
    expect(STANDING_ONLY.has('selflob')).toBe(true);
  });

  it('still says how to jump: the move list is an offer, not a replacement for the dunk', () => {
    expect(runwayTeachLine(running)).toContain('release to jump');
  });

  it('a lob in the air owns the line — catching it is the only thing that matters now', () => {
    expect(runwayTeachLine({ ...running, ballThrown: true })).toContain('CATCH IT');
  });
});

describe('lane/motion-dunks: the 360 called on the last steps', () => {
  it('is said in the same places, and the kick-up is said to be B on its own', () => {
    expect(WHOLE_SCOOP_ON).toBe(1); const line = runwayTeachLine({ ...running, also: `${WHOLE_TEACH} · ${SCOOP_TEACH}` }); expect(line).toContain('B+RIGHT 360'); expect(line).toContain('B KICK-UP');
    expect(SCOOP_TIP).toMatch(/last steps.*360.*KICK-UP is B on its own/); expect(runwayTrickFor('B', null)?.id).toBe('kickup');
    for (const r of SCOOP_SHEET_ROWS) { expect(buttonMap('dunk').some((x) => x.input === r.input && x.action === r.action)).toBe(true); expect(`${r.input} ${r.action}`.length).toBeLessThanOrEqual(PANEL_MAX_CHARS); }
    for (const t of [SCOOP_TIP, `HOLD to run · ${WHOLE_TEACH} · ${SCOOP_TEACH}`]) { const said = touchHint(t, 'dunk'); expect(said).not.toMatch(/D-PAD|\bB\b/); expect(said).toMatch(/STICK RIGHT \+ STYLE on the last steps/i); expect(said).toContain('360'); }   // on the phone in its own words
    expect(touchHint(line, 'dunk')).toBe('STICK RIGHT + STYLE ON THE LAST STEPS = 360 — then release to jump');
  });
  it('the stick calls it only when it is held to the right', () => {
    expect([stickCallsRight(1, 0), stickCallsRight(0.7, -0.5), stickCallsRight(0.5, 0), stickCallsRight(0.65, -0.75), stickCallsRight(0, -1), stickCallsRight(-1, 0)]).toEqual([true, true, false, false, false, false]);
  });
});
describe('lane/motion-dunks: the between-the-legs called on the last steps', () => {
  it('is said on the run, standing and on the controls sheet, and only while its switch is on', () => {
    const line = runwayTeachLine({ ...running, also: WHOLE_TEACH });
    expect(line).toContain('B+DOWN on the last steps BETWEEN THE LEGS'); expect(line).toContain('B KICK-UP'); expect(line).toContain('release to jump');
    expect(runwayTeachLine(running)).not.toContain('BETWEEN THE LEGS');
    expect(WHOLE_TIP).toMatch(/last steps.*BETWEEN THE LEGS.*KICK-UP/);
    expect(buttonMap('dunk').some((r) => r.action === WHOLE_SHEET_ROW.action)).toBe(WHOLE_DUNK_ON >= 1);
    expect(`${WHOLE_SHEET_ROW.input} ${WHOLE_SHEET_ROW.action}`.length).toBeLessThanOrEqual(PANEL_MAX_CHARS);
    for (const t of [WHOLE_TIP, `HOLD to run · ${WHOLE_TEACH}`]) expect(touchHint(t, 'dunk')).not.toMatch(/D-PAD|\bB\b/);
  });
});

describe('the Dubble Up (DUNK MOTION phase 10)', () => {
  it('the two-foot hop is gone: A on the run is the take-off, and nothing on the runway teaches a DOUBLE-UP', () => {
    expect(RUNWAY_TRICKS.some((t) => t.btn === 'A')).toBe(false);
    expect(runwayTeachLine({ distToLine: 2, speed: 6, ballThrown: false })).not.toContain('DOUBLE-UP');
  });
  it('with a helper out, the runway says what the Dubble Up is', () => {
    const line = runwayTeachLine({ distToLine: 5, speed: 6, ballThrown: false, dubble: true });
    expect(line).toContain('DUBBLE UP'); expect(line).toContain('A');
  });
});
