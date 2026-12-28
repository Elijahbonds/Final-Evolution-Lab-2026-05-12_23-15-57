// quality pass 6, item #45: last vs today on the same grid; each measure with last, today, the change and a trust rating with a
// one-line reason; and the proof: a low-trust change never appears as a win.
import { describe, expect, it } from 'vitest';
import { GRADED_CHECKS, type BandWord } from '@/lib/screen/PROPOSED-thresholds';
import { TRUST_REASON_LINES, TRUST_WORDS } from '@/lib/screen/copy';
import type { TrustLevel, TrustRow } from '@/lib/screen/trust-rows';
import { winsAndFocus } from './plainCues';
import { JUMP_SAME_BAND_IN, MEASURE_VIEW, REVEAL_COPY, REVEAL_VIEWS, buildReveal, gridLines, revealRows, runFromSaved, winsOf, type RevealRun } from './rescreenReveal';

const run = (bands: Record<string, BandWord | null>, o: Partial<RevealRun> = {}): RevealRun => ({ checks: Object.entries(bands).map(([id, band]) => ({ id, band })), ...o });
const trust = (id: string, level: TrustLevel, reasons: TrustRow['reasons'] = []): TrustRow => ({ id: id as TrustRow['id'], level, reasons });
const row = (rows: ReturnType<typeof revealRows>, id: string) => rows.find((r) => r.id === id)!;
const LEVELS: readonly TrustLevel[] = ['high', 'medium', 'low'];

describe('#45 the reveal', () => {
  it('each measure shows last, today and the change, with a trust rating and a one-line reason', () => {
    const rows = revealRows(
      run({ 'ohs.kneeCave': 'yellow', 'ohs.depth': 'green', 'sls.hipDrop': 'green' }, { jumpBestIn: 18, trust: [trust('ohs.kneeCave', 'high'), trust('jump.height', 'high')] }),
      run({ 'ohs.kneeCave': 'green', 'ohs.depth': 'green', 'sls.hipDrop': 'red' }, { jumpBestIn: 19.5, trust: [trust('ohs.kneeCave', 'high'), trust('jump.height', 'high')] }),
    );
    expect(row(rows, 'ohs.kneeCave')).toMatchObject({ last: 'Yellow', today: 'Green', change: 'Yellow to Green', verdict: 'win', trust: 'high', trustLabel: TRUST_WORDS.high });
    expect(row(rows, 'ohs.depth')).toMatchObject({ last: 'Green', today: 'Green', change: 'No change', verdict: 'same' });
    expect(row(rows, 'sls.hipDrop')).toMatchObject({ change: 'Green to Red', verdict: 'focus' });
    expect(row(rows, 'jump.height')).toMatchObject({ last: '18 in', today: '19.5 in', change: '+1.5 in', verdict: 'win' });
    for (const r of rows) { expect(r.reason.length).toBeGreaterThan(5); expect(r.reason).not.toContain('\n'); expect(r.label).toBeTruthy(); }
  });

  it('THE PROOF: for every band pair and every trust pair, a Low-trust change is never a win', () => {
    const bands: BandWord[] = ['red', 'yellow', 'green'];
    let lowImprovements = 0;
    for (const check of GRADED_CHECKS) for (const l of bands) for (const t of bands) for (const tl of LEVELS) for (const tt of LEVELS) {
      const last = run({ [check.id]: l }, { trust: [trust(check.id, tl, ['dim'])] });
      const today = run({ [check.id]: t }, { trust: [trust(check.id, tt, ['cutOff'])] });
      const rows = revealRows(last, today);
      const r = row(rows, check.id);
      const low = tl === 'low' || tt === 'low';
      expect(r.trust).toBe(low ? 'low' : tl === 'medium' || tt === 'medium' ? 'medium' : 'high');
      if (low) {
        if (bands.indexOf(t) > bands.indexOf(l)) lowImprovements++;
        expect(r.verdict).toBe('unsure');
        expect(winsOf(rows)).toEqual([]);
        expect(buildReveal(last, today)!.wins).toEqual([]);
        // and the wins card never words it as a win either
        expect(winsAndFocus({ checks: [], priorities: [] }, rows).wins).toEqual([]);
      } else if (bands.indexOf(t) > bands.indexOf(l)) {
        expect(r.verdict).toBe('win');
        expect(winsOf(rows).map((w) => w.id)).toEqual([check.id]);
      }
    }
    expect(lowImprovements).toBeGreaterThan(100);        // the loop really did meet better-today reads at Low trust
  });

  it('the jump: a Low-trust rise is not a win; a rise inside the read\'s own wobble is "No change"', () => {
    const j = (a: number, b: number, lv: TrustLevel) => row(revealRows(run({}, { jumpBestIn: a, trust: [trust('jump.height', 'high')] }), run({}, { jumpBestIn: b, trust: [trust('jump.height', lv, ['under240'])] })), 'jump.height');
    expect(j(18, 21, 'low')).toMatchObject({ verdict: 'unsure', trust: 'low', reason: TRUST_REASON_LINES.under240 });
    expect(j(18, 21, 'medium').verdict).toBe('win');
    expect(j(18, 18 + JUMP_SAME_BAND_IN, 'high')).toMatchObject({ verdict: 'same', change: 'No change' });
    expect(j(20, 18, 'high')).toMatchObject({ verdict: 'focus', change: '−2 in' });
  });

  it('a measure one run did not read is unsure, Low, and says why; one neither run read is left out', () => {
    const rows = revealRows(run({ 'ohs.kneeCave': null, 'ohs.depth': null }), run({ 'ohs.kneeCave': 'green', 'ohs.depth': null }));
    expect(row(rows, 'ohs.kneeCave')).toMatchObject({ last: 'Not read', today: 'Green', verdict: 'unsure', trust: 'low', reason: REVEAL_COPY.notRead });
    expect(rows.some((r) => r.id === 'ohs.depth')).toBe(false);
    expect(winsOf(rows)).toEqual([]);
  });

  it('a saved run carries no trust rows: it reads Medium and says so, never High', () => {
    const saved = runFromSaved({ runId: 'r1', checks: [{ id: 'ohs.kneeCave', band: 'yellow' }], flags: [], jumpBestIn: 17 }, '2026-11-01T10:00:00.000Z')!;
    const r = row(revealRows(saved, run({ 'ohs.kneeCave': 'green' }, { trust: [trust('ohs.kneeCave', 'high')] })), 'ohs.kneeCave');
    expect(r).toMatchObject({ trust: 'medium', reason: REVEAL_COPY.savedNoTrust, verdict: 'win' });
    expect(runFromSaved(null)).toBeNull();
    expect(runFromSaved({ checks: 'x' })).toBeNull();
    expect(runFromSaved({ checks: [{ id: 'a', band: 'purple' }, null, { band: 'green' }] })!.checks).toEqual([{ id: 'a', band: null }]);
  });

  it('front, side and back are always there, on the SAME gridlines and plumb line for last and today', () => {
    const reveal = buildReveal(run({ 'ohs.kneeCave': 'yellow', 'ohs.depth': 'green' }), run({ 'ohs.kneeCave': 'green', 'ohs.depth': 'green' }))!;
    expect(reveal.panes.map((p) => p.view)).toEqual(REVEAL_VIEWS);
    const g = gridLines();
    for (const p of reveal.panes) expect(p.grid).toBe(reveal.panes[0].grid);     // one grid object: both columns draw it
    expect(reveal.panes[0].grid).toEqual(g);
    expect(g.plumbX).toBe(0.5);
    expect(g.vertical).toContain(0.5);
    expect(reveal.panes.find((p) => p.view === 'front')!.rows.map((r) => r.id)).toEqual(['ohs.kneeCave']);
    expect(reveal.panes.find((p) => p.view === 'side')!.rows.map((r) => r.id)).toEqual(['ohs.depth']);
    expect(reveal.panes.find((p) => p.view === 'back')).toMatchObject({ rows: [], empty: REVEAL_COPY.nothingFromBack });
    expect(reveal.panes.flatMap((p) => p.rows).length).toBe(reveal.rows.length);   // every row sits in exactly one pane
  });

  it('every graded check and the jump has a view; no last run means no reveal', () => {
    for (const c of GRADED_CHECKS) expect(MEASURE_VIEW[c.id], c.id).toMatch(/^(front|side)$/);
    expect(MEASURE_VIEW['jump.height']).toBeTruthy();
    expect(buildReveal(null, run({}))).toBeNull();
  });
});
