// THE LAST FIVE SCORE BARS (quality plan phase 3, slice 8; owner, decision card 2026-12-29: "Same arrangement as the other 13
// modes"): Big Air, the sprint, Brain Brawl, the timing games and the Duel's plain HUD, behind `ui.scoreBarsOne`.
// A Babylon host cannot be rendered here, so this reads the hosts' source: at 1 each draws ONE HudTopBar with the score at the
// left end and the clock or the round at the right end; at 0 each draws what it drew before (the old class strings are held
// here, letter for letter). It lives under tests/ because lib/ui/controlsScreen.scan.test.ts reads every file in components/games
// that names the controls hint as a host. The pictures (scripts/probes/quality-p3/answers.mts --plan=bars) are the check on the look.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FEEL_KNOBS, FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { SCORE_BARS_ONE, scoreBarsOneOn } from '@/lib/ui/inGameKit';
import { SCORE_BAR_BEFORE, ScoreBarBefore } from '@/components/games/score-bars-before';
import { HudTopBar, hudTopBarClass } from '@/components/games/tv-hud';

const read = (f: string) => readFileSync(path.resolve(__dirname, '../../components/games', f), 'utf8');
/** The text between two marks, the first after `from`. */
const between = (src: string, from: string, to: string) => { const a = src.indexOf(from); expect(a, from).toBeGreaterThan(-1); const b = src.indexOf(to, a + from.length); expect(b, to).toBeGreaterThan(a); return src.slice(a, b); };
const inOrder = (src: string, marks: string[]) => { let at = -1; for (const m of marks) { const i = src.indexOf(m, at + 1); expect(i, `"${m}" after the one before it`).toBeGreaterThan(at); at = i; } };

describe('ui.scoreBarsOne: the switch', () => {
  it('a 0/1 switch, shipped 1, the last row of the catalogue, its constant in lib/ui/inGameKit.ts', () => {
    const k = FEEL_KNOB_BY_ID.get('ui.scoreBarsOne')!;
    expect(k).toBeDefined();
    expect(SCORE_BARS_ONE).toBe(1);
    expect(scoreBarsOneOn()).toBe(true);
    expect([k.def, k.min, k.max, k.step]).toEqual([1, 0, 1, 1]);
    expect(k.source).toBe('lib/ui/inGameKit.ts SCORE_BARS_ONE');
    expect(k.group).toBe('In-game screens');
    expect(FEEL_KNOBS[FEEL_KNOBS.length - 1].id).toBe('ui.scoreBarsOne');
    expect(FEEL_KNOBS[FEEL_KNOBS.length - 2].id).toBe('ui.endActionsMore');
  });
});

describe('the rows as they were (ui.scoreBarsOne 0), letter for letter', () => {
  it('Brain Brawl, the timing games, the Duel: the three hand-written rows', () => {
    expect(SCORE_BAR_BEFORE.brainbrawl).toBe('absolute inset-x-0 top-0 flex items-start justify-between gap-2 px-2 py-2 sm:px-4 sm:py-3');
    expect(SCORE_BAR_BEFORE.timing).toBe('absolute inset-x-0 top-0 flex items-start justify-between gap-[12px] px-[16px] py-3');
    expect(SCORE_BAR_BEFORE.duel).toBe('absolute inset-x-0 top-0 flex justify-between px-4 py-3');
    expect(renderToStaticMarkup(h(ScoreBarBefore, { host: 'brainbrawl', 'data-bb': 'topbar' }, 'x')))
      .toBe('<div data-bb="topbar" class="absolute inset-x-0 top-0 flex items-start justify-between gap-2 px-2 py-2 sm:px-4 sm:py-3">x</div>');
    expect(renderToStaticMarkup(h(ScoreBarBefore, { host: 'duel' }, 'x'))).toBe('<div class="absolute inset-x-0 top-0 flex justify-between px-4 py-3">x</div>');
  });
  it('Big Air and the sprint: the column at the top-left, still in the host, drawn only at 0', () => {
    const air = read('air-session-babylon.tsx');
    const airOld = between(air, 'if (!scoreBarsOneOn()) return (', 'return (\n            <div {...HUD_CLEAR_CORNER}');
    inOrder(airOld, [`<div className="absolute left-4 top-4 z-20 flex flex-col items-start">\n            <ScoreValue value={String(hud.score ?? 0)} size="score" tone="score" />\n            <HudText size="label" alpha={0.6}>ATTEMPT {String(hud.attempt ?? '—')} · {String(hud.phase ?? '')}</HudText>`,
      '<HudChip plate={false} fill={0.15} tone="you" className="rounded">', '<HudChip plate={false} fill={0.15} tone="score" className="rounded">COMBO x{hud.combo}</HudChip>', 'BEST {readout.best}</HudChip>',
      '<HudChip size="value" tone={hudMomentTone(readout.banner)} className="mt-2">{readout.banner}</HudChip>', 'JUDGES BEST {hud.judge}', '<div className="absolute right-4 top-4 z-20 flex flex-col items-end gap-2">{side}</div>']);
    const sprint = read('sprint-babylon.tsx');
    expect(sprint).toContain(`{phase === 'playing' && !scoreBarsOneOn() && (\n            <div className="absolute left-4 top-4 z-20 flex flex-col items-start gap-1">\n              <HudPlate className="px-3 py-1.5">\n                <ScoreValue value={\`\${String(hud.clock ?? 0)}s\`} tone="score" pop={false} />`);
    expect(sprint).toContain(`{phase === 'playing' && !scoreBarsOneOn() && typeof hud.hint === 'string' && hud.hint && !hud.photoSrc && (\n            <HudPlate className="absolute right-4 top-4 z-20 max-w-[45%] px-2 py-1 text-right">`);
  });
  it('the timing games at 0: the seven cells in their old order', () => {
    expect(read('timing-babylon.tsx')).toContain('if (!scoreBarsOneOn()) return <ScoreBarBefore host="timing">{roundCell}{clockCell}{flowCell}{blockCell}{scoreCell}{comboCell}{beatCell}</ScoreBarBefore>;');
  });
  it('Brain Brawl at 0 and at 1: the same cells, only the box differs', () => {
    expect(read('brainbrawl-babylon.tsx')).toContain('return scoreBarsOneOn() ? <HudTopBar gap data-bb="topbar">{cells}</HudTopBar> : <ScoreBarBefore host="brainbrawl" data-bb="topbar">{cells}</ScoreBarBefore>;');
  });
  it('the Duel at 0: the two columns of plates and the round between, inside the old box', () => {
    const duel = read('duel-babylon.tsx');
    const old = between(duel, '{showHud && !bars2 && !scoreBarsOneOn() && (', '</ScoreBarBefore>');
    inOrder(old, ['<ScoreBarBefore host="duel">', '<div className="flex flex-col items-start gap-1">', 'label="HP"', 'label="GUARD"', '<CombatRound round={hnode(hud.round, 1)}', '<CombatClock seconds={hud.timeLeft} redAt={10} />', '<div className="flex flex-col items-end gap-1">', 'label="FOE HP"', 'label="FOE GUARD"', 'label="FOE POWER"']);
  });
});

describe('the one arrangement (ui.scoreBarsOne 1): score left, clock or round right', () => {
  it('the kit\'s bar in px for the timing games is the old row\'s box, class for class; Brain Brawl\'s is the frame\'s 16 px', () => {
    expect(hudTopBarClass({ fixed: true })).toBe(SCORE_BAR_BEFORE.timing);
    expect(hudTopBarClass({ gap: true })).toBe('absolute inset-x-0 top-0 flex items-start justify-between gap-2 px-4 py-3');
    expect(renderToStaticMarkup(h(HudTopBar, { gap: true, 'data-bb': 'topbar' }, 'x'))).toBe('<div data-hud-top-bar="split" data-bb="topbar" class="absolute inset-x-0 top-0 flex items-start justify-between gap-2 px-4 py-3">x</div>');
    expect(renderToStaticMarkup(h(HudTopBar, null, 'x'))).not.toContain('data-bb');
  });
  it('the timing games: score, combo, beat | FLOW, block | round, clock', () => {
    // TEST CHANGED (2026-12-29): the locator was '<HudTopBar fixed>'; the bar now also carries its measuring ref, the wrap class and
    // its layer (below), so the locator is the opening of the same tag. Every assertion about the row is as it was.
    const bar = between(read('timing-babylon.tsx'), '<HudTopBar fixed ', '</HudTopBar>');
    inOrder(bar, ['data-hud-bar-end="score"', '{scoreCell}{comboCell}{beatCell}', '{flowCell}{blockCell}', 'data-hud-bar-end="clock"', '{roundCell}{clockCell}']);
    expect(bar).not.toMatch(/gap-3|gap-2\b/);   // spacing in px only: the row must not grow with the phone's text size
  });
  it('the timing games, 2026-12-29: a bar that fits is the one row; one that does not keeps its ends and puts FLOW and the block chip under', () => {
    const timing = read('timing-babylon.tsx');
    expect(timing).toContain("<HudTopBar fixed barRef={barFit.ref} className={barFit.wrapped ? HUD_BAR_WRAPPED : ''} style={HUD_OVER_CINEMA_BARS}>");
    // not wrapped: the two cells are the bar's own children, between the two ends, as before
    expect(timing).toContain("{barFit.wrapped ? <div {...{ [HUD_BAR_MID_ATTR]: '' }} className={HUD_BAR_MID_WRAPPED}>{flowCell}{blockCell}</div> : <>{flowCell}{blockCell}</>}");
    // what hangs under a one-row bar (the host's blocks at top-12 and top-14, the bar's later siblings) moves down only while the bar
    // is two rows: the class is the wrapped bar's own
    expect((timing.match(/className="absolute [^"]*\btop-1[24]\b/g) ?? []).length).toBeGreaterThanOrEqual(6);
    expect(timing).toContain('<HudFrame>');
    // measured when the bar's words or numbers change, not on every frame: every cell's content is in the key
    const key = between(timing, 'const barFit = useHudBarFit([', "].join('|'));");
    for (const k of ['hud.round', 'hud.clock', 'flow >= 0', 'hud.kinetic', 'hud.blockReady', 'hud.score', 'hud.combo', 'hud.beatPulse']) expect(key, k).toContain(k);
    // the old row (the switch at 0) is not measured, lifted or wrapped: it is as it was
    expect(timing).toContain('if (!scoreBarsOneOn()) return <ScoreBarBefore host="timing">{roundCell}{clockCell}{flowCell}{blockCell}{scoreCell}{comboCell}{beatCell}</ScoreBarBefore>;');
  });
  it('the sprint, 2026-12-29: SUB-13 when behind is the HUD\'s faint step (4.5:1 on the plate), not 0.5 (4.0 to 4.3:1); ahead it is green, as before', () => {
    const sprint = read('sprint-babylon.tsx');
    const bar = between(sprint, '<HudTopBar flow gap>', '</HudTopBar>');
    expect(bar).toContain("<HudChip tone={hud.sub13.startsWith('+') ? 'good' : 'text'} alpha={hud.sub13.startsWith('+') ? 1 : HUD_TEXT_ALPHA.faint} size=\"value\" style={{ fontWeight: 800 }}>SUB-13 {hud.sub13}</HudChip>");
    expect(bar).not.toMatch(/alpha=\{[^}]*0\.5\}/);
    // the column of the switch at 0 keeps its 0.5: that arrangement is as it was
    const old = between(sprint, "{phase === 'playing' && !scoreBarsOneOn() && (", 'IMPROVE (2026-10-06): the last called split');
    expect(old).toContain("alpha={hud.sub13.startsWith('+') ? 1 : 0.5}");
  });
  it('Big Air: the score | ATTEMPT n · phase; NEXT, COMBO, BEST, the trick\'s name, the note and the judges under the bar', () => {
    const air = read('air-session-babylon.tsx');
    const bar = between(air, '<HudTopBar flow align="center" gap>', '</HudTopBar>');
    inOrder(bar, ['<Scorebug><ScoreValue value={String(hud.score ?? 0)} size="score" tone="score" /></Scorebug>', "ATTEMPT {String(hud.attempt ?? '—')} · {String(hud.phase ?? '')}"]);
    const under = between(air, '<div data-hud-under-bar', '})()}');
    inOrder(under, ["NEXT {hud.nextFoot === 'L' ? '◀ LEFT' : 'RIGHT ▶'}", 'COMBO x{hud.combo}', 'BEST {readout.best}', '{readout.banner}</HudChip>', '{hud.note}', 'JUDGES BEST {hud.judge}', '{side}']);
    expect(under).not.toContain('plate={false}');   // every chip of the new arrangement is on the HUD's plate
    // the bar and what hangs under it are one column, so a tall bar pushes the rest down instead of covering it
    expect(air).toContain('<div {...HUD_CLEAR_CORNER} className="absolute inset-x-0 top-0 z-20 flex flex-col">\n              <HudTopBar flow align="center" gap>');
  });
  it('the sprint: the clock (its score) | PACER, SUB-13 | distance · phase; the small print, the split, the false starts and the hint under the bar', () => {
    const sprint = read('sprint-babylon.tsx');
    const bar = between(sprint, '<HudTopBar flow gap>', '</HudTopBar>');
    expect(sprint).toContain('<div {...HUD_CLEAR_CORNER} className="absolute inset-x-0 top-0 z-20 flex flex-col">\n              <HudTopBar flow gap>');
    inOrder(bar, ['<ScoreValue value={`${String(hud.clock ?? 0)}s`} tone="score" pop={false} />', 'PACER {hud.gap}', 'SUB-13 {hud.sub13}', "{String(hud.distance ?? '')} · {String(hud.phase ?? '')}"]);
    const under = between(sprint, '<div data-hud-under-bar', "{phase === 'playing' && !scoreBarsOneOn() && (");
    inOrder(under, ["speed {String(hud.speed ?? 0)} m/s · top {String(hud.top ?? 0)} · rival {String(hud.rival ?? '')}", '{hud.split}', "false starts {String(hud.falseStarts)} · {String(hud.falseStartRule ?? '')}", '{hud.hint}']);
  });
  it('the Duel\'s plain HUD: rounds won (yours, theirs) | the five plates | ROUND n and its clock; the fight bars are untouched', () => {
    const duel = read('duel-babylon.tsx');
    const bar = between(duel, '{showHud && !bars2 && scoreBarsOneOn() && (', '</HudTopBar>');
    inOrder(bar, ['<HudTopBar gap>', '<HudScore you={hnode(hud.wins, 0)} them={hnode(hud.foeWins, 0)} />', 'label="HP"', 'label="GUARD"', 'label="FOE HP"', 'label="FOE GUARD"', 'label="FOE POWER"', 'ROUND {hnode(hud.round, 1)}', '<CombatClock seconds={hud.timeLeft} redAt={10} />', '{hud.hint}', '<PerfGradeChip mode="duel" />']);
    // what players see with the shipped switches is the shared fight bars, and that branch does not read this switch
    const bars = between(duel, '{showHud && bars2 && (', '{/* The plain HUD');
    expect(bars).toContain('<DuelBarsRow hud={hud}>');
    expect(bars).not.toContain('scoreBarsOneOn');
  });
  it('no word changed: every label of the old arrangement is in the new one, per host', () => {
    const words: Record<string, string[]> = {
      'air-session-babylon.tsx': ['ATTEMPT {', 'NEXT {', 'COMBO x{', 'BEST {readout.best}', 'JUDGES BEST {'],
      'sprint-babylon.tsx': ['speed {String(hud.speed', ' m/s · top ', ' · rival {', 'PACER {', 'SUB-13 {', 'false starts {'],
      'duel-babylon.tsx': ['label="HP"', 'label="GUARD"', 'label="FOE HP"', 'label="FOE GUARD"', 'label="FOE POWER"'],
    };
    for (const [f, list] of Object.entries(words)) for (const w of list) expect((read(f).split(w).length - 1), `${f}: "${w}" once per arrangement`).toBe(2);
  });
});
