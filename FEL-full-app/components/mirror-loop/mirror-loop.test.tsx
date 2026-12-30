// quality pass 6: the new surfaces as markup. NO SCREEN WAS SEEN: these check structure, words and that nothing is wider than a
// 390 px phone by a fixed width, not looks. With every switch at its shipped 0 each mounted piece draws nothing.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { NutritionLog, RingsView } from '@/components/kitchens/nutrition-log';
import { parseMeal } from '@/lib/kitchens/nutrition/parse';
import { addConfirmed, emptyNutritionState, ringsFor, totalsOf } from '@/lib/kitchens/nutrition/rings';
import { buildBrain } from '@/lib/mirror-loop/athleteBrain';
import { GUIDE_WARNING, guideState, matchOutline } from '@/lib/mirror-loop/captureGuide';
import { linkChanges, focusLinks, PLAN_COPY } from '@/lib/mirror-loop/planLinks';
import { buildReveal } from '@/lib/mirror-loop/rescreenReveal';
import { LEVEL_LABEL, MUSCLE_IDS, muscleStrain, strainSummary, type StrainSession } from '@/lib/mirror-loop/strainMap';
import * as SW from '@/lib/mirror-loop/switches';
import { bannedIn } from '@/lib/mirror-loop/wording';
import { AthleteBrainPanel, BrainView } from './athlete-brain';
import { CaptureGuide, CaptureGuideView } from './capture-guide';
import { PlanLinksPanel, PlanLinksView } from './plan-links';
import { ResultsLoop, RevealView, WinsFocusView } from './results-loop';
import { StrainMapPanel, StrainView } from './strain-map';

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el).replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/&quot;/g, '"');
const all = (m: string, re: RegExp) => [...m.matchAll(re)].map((x) => x[1]);
const SUMMARY = { checks: [{ id: 'ohs.kneeCave', band: 'green' as const }, { id: 'sls.hipDrop', band: 'red' as const }], priorities: ['sls.hipDrop'], jumpBestIn: 20, flags: [] } as never;

const ON = ['MIRROR_LOOP_WINS_FOCUS', 'MIRROR_LOOP_PLAN_LINKS', 'MIRROR_LOOP_STRAIN_MAP', 'MIRROR_LOOP_ATHLETE_BRAIN'], READ_ON = ['winsFocusOn', 'planLinksOn', 'strainMapOn', 'athleteBrainOn'];
describe('four of the eight ship ON (owner, 2026-12-30: turn those switches on); at 0 each mounted piece draws nothing', () => {
  afterEach(() => resetFeelForTests());
  it('four constants are 1, four are 0, and the readers say the same', () => {
    const consts = Object.entries(SW).filter(([k]) => k.startsWith('MIRROR_LOOP_'));
    expect(consts).toHaveLength(8);
    for (const [k, v] of consts) expect(v, k).toBe(ON.includes(k) ? 1 : 0);
    const readers = Object.entries(SW).filter(([, v]) => typeof v === 'function') as [string, () => boolean][];
    expect(readers).toHaveLength(8);
    for (const [k, on] of readers) expect(on(), k).toBe(READ_ON.includes(k));
  });
  it('off: no markup from any of the seven mounts', () => {
    setFeelUser(true); setFeelSession(null); for (const id of ['winsFocus', 'planLinks', 'strainMap', 'athleteBrain']) setFeelOverride(`mirrorLoop.${id}`, 0);
    expect(html(h(ResultsLoop, { summary: SUMMARY }))).toBe('');
    expect(html(h(CaptureGuide, { frameRef: { current: null } }))).toBe('');
    expect(html(h(StrainMapPanel, {}))).toBe('');
    expect(html(h(PlanLinksPanel, {}))).toBe('');
    expect(html(h(AthleteBrainPanel, {}))).toBe('');
    expect(html(h(NutritionLog, {}))).toBe('');
  });
  it('each is wired where the plan puts it', () => {
    const src = (f: string) => readFileSync(join(__dirname, '../..', f), 'utf8');
    expect(src('app/play/mirror/assess/_components/results-view.tsx')).toContain('<ResultsLoop summary={s} />');
    expect(src('app/play/mirror/assess/_components/assess-app.tsx')).toContain('<CaptureGuide frameRef={guideFrameRef}');
    for (const tag of ['<StrainMapPanel />', '<PlanLinksPanel />', '<AthleteBrainPanel />']) expect(src('app/train/page.tsx')).toContain(tag);
    expect(src('components/kitchens/fuel-view.tsx')).toContain('<NutritionLog />');
    expect(src('components/kitchens/fuel-youth-view.tsx')).not.toContain('NutritionLog');      // the under-18 floor never shows calories
  });
});

describe('#44 the capture guide', () => {
  const framing = { ok: false, issues: ['cutOffBottom' as const], worst: 'cutOffBottom' as const, instruction: 'x', bodyFill: 0.7, visibility: 0.9 };
  it('four checks with a status each, a warning per failed check, the lowered trust, an outline, and no control at all', () => {
    const state = guideState({ framing, tilt: { beta: 90, gamma: 15 }, grid: null });
    const m = html(h(CaptureGuideView, { state, outline: matchOutline(null), matched: false }));
    expect(all(m, /data-guide-check="(\w+)"/g)).toEqual(['fullBody', 'level', 'light', 'background']);
    expect(all(m, /data-status="(\w+)"/g)).toEqual(['fail', 'fail', 'ok', 'unknown']);
    expect(m).toContain(GUIDE_WARNING.level);
    for (const w of state.warnings) expect(m).toContain(w);
    expect(m).toContain('data-guide-trust="low"');
    expect(m).toContain('data-guide-outline="default"');
    expect(m).not.toMatch(/<button|<input|disabled/);
    expect(m).toContain('pointer-events-none');
    expect(m).toMatch(/role="status"|aria-live="polite"/);
  });
  it('a last-time outline is drawn as the last one', () => {
    const m = html(h(CaptureGuideView, { state: guideState({ framing: { ...framing, ok: true, issues: [], worst: null } }), outline: matchOutline({ x0: 0.2, y0: 0.1, x1: 0.6, y1: 0.9 }), matched: true }));
    expect(m).toContain('data-guide-outline="last"');
    expect(m).toContain('data-guide-trust="high"');
  });
});

describe('#45 and #46 on the result card', () => {
  const reveal = buildReveal(
    { at: '2026-11-20T10:00:00.000Z', checks: [{ id: 'ohs.kneeCave', band: 'yellow' }, { id: 'ohs.depth', band: 'red' }, { id: 'sls.hipDrop', band: 'green' }], jumpBestIn: 18 },
    { checks: [{ id: 'ohs.kneeCave', band: 'green' }, { id: 'ohs.depth', band: 'green' }, { id: 'sls.hipDrop', band: 'red' }], jumpBestIn: 20,
      trust: [{ id: 'ohs.kneeCave', level: 'high', reasons: [] }, { id: 'ohs.depth', level: 'low', reasons: ['dim'] }, { id: 'sls.hipDrop', level: 'high', reasons: [] }, { id: 'jump.height', level: 'high', reasons: [] }] },
  )!;
  const m = html(h(RevealView, { reveal }));
  it('front, side and back, each with last and today on the same grid and plumb line', () => {
    expect(all(m, /data-reveal-pane="(\w+)"/g)).toEqual(['front', 'side', 'back']);
    const grids = all(m, /data-reveal-grid="(\w+)"/g);
    expect(grids).toEqual(['last', 'today', 'last', 'today', 'last', 'today']);
    const svgs = [...m.matchAll(/<svg[^>]*data-reveal-grid="\w+"[^>]*>([\s\S]*?)<\/svg>/g)].map((x) => x[1].replace(/<text[\s\S]*?<\/text>/g, ''));
    expect(svgs).toHaveLength(6);
    for (const g of svgs) expect(g).toBe(svgs[0]);                 // the same lines under every picture
    expect(svgs[0]).toContain('data-plumb');
  });
  it('each measure: last, today, the change, a trust word and its reason; THE LOW-TRUST CHANGE IS NOT MARKED A WIN', () => {
    expect(all(m, /data-reveal-row="([\w.]+)"/g).sort()).toEqual(['jump.height', 'ohs.depth', 'ohs.kneeCave', 'sls.hipDrop']);
    const row = (id: string) => new RegExp(`data-reveal-row="${id.replace('.', '\\.')}"[^>]*`).exec(m)![0];
    expect(row('ohs.kneeCave')).toMatch(/data-verdict="win"/);
    expect(row('ohs.kneeCave')).toMatch(/data-trust="medium"/);        // the saved run has no trust rows
    expect(row('ohs.depth')).toMatch(/data-verdict="unsure"/);          // Red to Green, but Low trust
    expect(row('ohs.depth')).toMatch(/data-trust="low"/);
    expect(row('sls.hipDrop')).toMatch(/data-verdict="focus"/);
    for (const r of reveal.rows) { for (const t of [r.label, r.last, r.today, r.change, r.trustLabel, r.reason]) expect(m).toContain(t); }
  });
  it('wins and focus: at most 3 wins, 1 to 2 focus cues, the Low-trust change is not among the wins', () => {
    const w = html(h(WinsFocusView, { summary: { checks: [{ id: 'ohs.kneeCave', band: 'green' }, { id: 'ohs.depth', band: 'green' }, { id: 'sls.hipDrop', band: 'red' }], priorities: ['sls.hipDrop'], trust: [{ id: 'ohs.depth', level: 'low', reasons: ['dim'] }] }, rows: reveal.rows }));
    const wins = all(w, /data-win="([\w.]+)"/g), focus = all(w, /data-focus="([\w.]+)"/g);
    expect(wins.length).toBeLessThanOrEqual(3);
    expect(wins).toContain('ohs.kneeCave');
    expect(wins).not.toContain('ohs.depth');
    expect(focus).toEqual(['sls.hipDrop']);
    expect(w).toContain('postural assessment');
    expect(bannedIn(w.replace(/<[^>]+>/g, ' '))).toEqual([]);
  });
});

describe('#47 the plan panel', () => {
  it('lists each change with its plan block, the next focus with its line, and has no approve control', () => {
    const links = linkChanges(
      [{ id: 'ohs.kneeCave', label: 'Knees cave in', verdict: 'win', trust: 'high' }, { id: 'sls.hipDrop', label: 'Hip drops', verdict: 'focus', trust: 'high' }],
      [{ blockId: 'b1', blockLabel: 'Block 1', exerciseName: 'Banded squat', findingId: 'ohs.kneeCave' }],
    );
    const m = html(h(PlanLinksView, { data: { links, focus: focusLinks(links, true), approved: [] } }));
    expect(all(m, /data-plan-link="([\w.]+)"/g)).toEqual(['ohs.kneeCave']);            // the focus is listed once, below
    expect(m).toContain('Block 1');
    expect(m).toContain('Banded squat');
    expect(all(m, /data-plan-focus="([\w.]+)"/g)).toEqual(['sls.hipDrop']);
    expect(m).toContain(PLAN_COPY.notInPlan);
    expect(m).toContain(PLAN_COPY.rewards);
    expect(m).not.toMatch(/<button|<input/);
  });
});

describe('#59 the muscle map', () => {
  const s = (day: string, kind: StrainSession['kind'], muscles: StrainSession['muscles'], effort: number, minutes: number): StrainSession => ({ day, kind, muscles, effort, minutes, source: 'log' });
  const log = [s('2026-12-22', 'lift', ['quads', 'glutes'], 3, 50), s('2026-12-21', 'plyo', ['calves'], 1, 20), s('2026-12-20', 'court', ['calves'], 1, 60)];
  const m = html(h(StrainView, { sessions: log, today: '2026-12-22', picked: 'quads', onPick: () => {} }));
  it('a front and a back figure; every muscle drawn at its level and listed with its label', () => {
    expect(all(m, /data-strain-figure="(\w+)"/g)).toEqual(['front', 'back']);
    const want = Object.fromEntries(muscleStrain(log, '2026-12-22').map((x) => [x.id, x.level]));
    const rows = Object.fromEntries([...m.matchAll(/data-muscle-row="(\w+)"[^>]*data-level="(\w+)"/g)].map((x) => [x[1], x[2]]));
    expect(rows).toEqual(want);
    for (const x of m.matchAll(/<rect[^>]*data-muscle="(\w+)"[^>]*data-level="(\w+)"/g)) expect(x[2], x[1]).toBe(want[x[1]]);
    expect(new Set(all(m, /<rect[^>]*data-muscle="(\w+)"/g))).toEqual(new Set(MUSCLE_IDS));
    expect([want.quads, want.calves, want.chest]).toEqual(['worked', 'recovering', 'rested']);
    for (const label of Object.values(LEVEL_LABEL)) expect(m).toContain(label);
  });
  it('the 7-day row shows exactly the summary\'s numbers, split three ways', () => {
    const sum = strainSummary(log, '2026-12-22');
    expect(all(m, /data-kind="(\w+)"/g)).toEqual(['lift', 'plyo', 'court']);
    expect(all(m, /data-kind-sessions="(\d+)"/g).map(Number)).toEqual(sum.kinds.map((k) => k.sessions));
    expect(all(m, /data-kind-minutes="(\d+)"/g).map(Number)).toEqual(sum.kinds.map((k) => k.minutes));
    expect(m).toContain(`data-sessions="${sum.sessions}"`);
    expect(m).toContain(`data-minutes="${sum.minutes}"`);
  });
  it('a muscle on the figure is a real control: role, label with its level, keyboard focus; the picked one lists its sessions', () => {
    const quad = /<rect[^>]*data-muscle="quads"[^>]*>/.exec(m)![0];
    expect(quad).toMatch(/role="button"/);
    expect(quad).toMatch(/tabindex="0"/i);
    expect(quad).toContain(`aria-label="Quads: ${LEVEL_LABEL.worked}"`);
    expect(m).toContain('data-muscle-detail="quads"');
  });
});

describe('#60 the rings', () => {
  it('four rings whose numbers are the totals of the confirmed rows', () => {
    const st = addConfirmed(emptyNutritionState(), '2026-12-22', parseMeal('3 eggs, chicken breast, rice').foods);
    const totals = totalsOf(st.days['2026-12-22']);
    const m = html(h(RingsView, { rings: ringsFor(totals, { kcal: 2472 }) }));
    expect(all(m, /data-ring="(\w+)"/g)).toEqual(['kcal', 'proteinG', 'carbG', 'fatG']);
    expect(all(m, /data-total="([\d.]+)"/g).map(Number)).toEqual([totals.kcal, totals.proteinG, totals.carbG, totals.fatG]);
    expect(all(m, /data-target="([\d.]*)"/g)).toEqual(['2472', '', '', '']);
  });
});

describe('#62 the Athlete Brain (list and flat map; the 3D view is not built)', () => {
  const graph = buildBrain([
    { id: 's', kind: 'session', title: 'Postural assessment', day: '2026-12-21' },
    { id: 'f', kind: 'finding', title: 'Hip drops', refs: ['s'] }, { id: 'c', kind: 'cue', title: 'Keep your hips level.', refs: ['f'] }, { id: 'n', kind: 'note', title: 'Alone' },
  ]);
  it('every record is one dot and one list row, each a button', () => {
    const m = html(h(BrainView, { graph, picked: null, onPick: () => {} }));
    expect(all(m, /data-brain-dot="(\w+)"/g).sort()).toEqual(['c', 'f', 'n', 's']);
    expect(all(m, /data-brain-point="(\w+)"/g).sort()).toEqual(['c', 'f', 'n', 's']);
    expect((m.match(/<button/g) ?? []).length).toBeGreaterThanOrEqual(8);
    expect((m.match(/<line/g) ?? []).length).toBe(graph.links.length);
    expect(m).not.toContain('data-brain-panel');
  });
  it('a picked point opens the panel with every linked record, grouped', () => {
    const m = html(h(BrainView, { graph, picked: 'f', onPick: () => {} }));
    expect(m).toContain('data-brain-panel="f"');
    expect(all(m, /data-panel-group="(\w+)"/g)).toEqual(['session', 'cue']);
    expect(all(m, /data-panel-link="(\w+)"/g)).toEqual(['s', 'c']);
  });
  it('nothing moves: no animation or transition class anywhere in the file (reduced motion is met by having none)', () => {
    const src = readFileSync(join(__dirname, 'athlete-brain.tsx'), 'utf8');
    expect(src).not.toMatch(/animate-|transition|requestAnimationFrame|@keyframes|framer-motion/);
  });
});

describe('390 px: no fixed width wider than a phone, and no text under 12 px, in any file of this pass', () => {
  const files = [...readdirSync(__dirname).filter((f) => f.endsWith('.tsx') && !f.endsWith('.test.tsx')).map((f) => join(__dirname, f)), join(__dirname, '../kitchens/nutrition-log.tsx'), join(__dirname, '../../app/play/mirror/_components/adults-only.tsx')];
  it.each(files)('%s', (file) => {
    const src = readFileSync(file, 'utf8');
    for (const x of src.matchAll(/(?<!max-)\b(?:min-)?w-\[(\d+)px\]/g)) expect(Number(x[1]), x[0]).toBeLessThanOrEqual(358);     // 390 less the page's 16 px sides
    expect(src).not.toMatch(/\b(?:min-w|w)-(?:96|\[4\d\dpx\]|screen-)/);
    for (const x of src.matchAll(/text-\[(\d+)px\]/g)) expect(Number(x[1]), x[0]).toBeGreaterThanOrEqual(12);
    expect(src).not.toMatch(/whitespace-nowrap(?![^"]*truncate)/);
  });
});
