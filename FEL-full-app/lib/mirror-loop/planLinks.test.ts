// quality pass 6, item #47, the proofs: coach approval is required before the client sees plan changes, and no training reward
// changes in-game attributes. Plus: a change links only to plan blocks a SAVED row ties it to.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SCREEN_NOTE_PREFIX } from '@/lib/coach/mirrorToProgram';
import {
  MAX_SUGGESTIONS, PLAN_COPY, TRAINING_REWARD_KINDS, clientPlanView, decideSuggestion, focusLinks, linkChanges, planRowsFromToday, rowTargets, suggestUpdates,
  trainingRewardFor, type MeasureChange, type PlanRow, type PlanSuggestion,
} from './planLinks';

const ROOT = join(__dirname, '../..');
const change = (id: string, label: string, verdict: MeasureChange['verdict'], trust: MeasureChange['trust'] = 'high'): MeasureChange => ({ id, label, verdict, trust });
const KNEE = change('ohs.kneeCave', 'Knees cave in (overhead squat)', 'win');
const HIP = change('sls.hipDrop', 'Hip drops (single-leg squat)', 'focus');
const HEEL = change('ohs.heelLift', 'Heels lift (overhead squat)', 'unsure', 'low');
const PLAN: PlanRow[] = [
  { blockId: 'b1', blockLabel: 'Block 1', exerciseName: 'Banded squat', coachNote: `${SCREEN_NOTE_PREFIX} Knees cave in was flagged for a closer look.` },
  { blockId: 'b1', blockLabel: 'Block 1', exerciseName: 'Side-lying clam', findingId: 'ohs.kneeCave' },
  { blockId: 'b2', blockLabel: 'Block 2', exerciseName: 'Goblet squat', coachNote: 'Knees out. Keep the chest tall.' },
  { blockId: 'b2', blockLabel: 'Block 2', exerciseName: 'Knee raise', coachNote: null },
];

describe('#47 links: only from saved plan rows', () => {
  it('a change is linked to the blocks whose saved rows targeted it, each exercise once', () => {
    const [knee, hip] = linkChanges([KNEE, HIP], PLAN);
    expect(knee.blocks).toEqual([{ blockId: 'b1', blockLabel: 'Block 1', exercises: ['Banded squat', 'Side-lying clam'] }]);
    expect(hip.blocks).toEqual([]);
  });
  it('NO INVENTED LINK: a coach\'s own note that happens to say "knees", or an exercise named like the measure, links nothing', () => {
    expect(rowTargets(PLAN[2], KNEE)).toBe(false);
    expect(rowTargets(PLAN[3], KNEE)).toBe(false);
    expect(rowTargets({ blockId: 'b', blockLabel: 'B', exerciseName: 'Knees cave in drill' }, KNEE)).toBe(false);
    expect(rowTargets({ blockId: 'b', blockLabel: 'B', exerciseName: 'x', coachNote: `${SCREEN_NOTE_PREFIX} Head float was flagged.` }, KNEE)).toBe(false);
    expect(rowTargets({ blockId: 'b', blockLabel: 'B', exerciseName: 'x', findingId: 'sls.hipDrop' }, KNEE)).toBe(false);
    expect(linkChanges([KNEE], []).every((l) => l.blocks.length === 0)).toBe(true);
  });
  it('the next focus is connected to the plan: its block, or the line that says who decides', () => {
    const withBlock = focusLinks(linkChanges([HIP], [{ blockId: 'b3', blockLabel: 'Block 3', exerciseName: 'Step-down', findingId: 'sls.hipDrop' }]), true);
    expect(withBlock).toEqual([{ measureId: 'sls.hipDrop', label: HIP.label, block: { blockId: 'b3', blockLabel: 'Block 3', exercises: ['Step-down'] }, line: PLAN_COPY.inPlan('Block 3') }]);
    expect(focusLinks(linkChanges([HIP], PLAN), true)[0]).toMatchObject({ block: null, line: PLAN_COPY.notInPlan });
    expect(focusLinks(linkChanges([HIP], PLAN), false)[0].line).toBe(PLAN_COPY.noCoach);
    expect(focusLinks(linkChanges([KNEE], PLAN), true)).toEqual([]);     // a win is not a focus
  });
  it('the Today payload becomes plan rows; junk becomes none', () => {
    const rows = planRowsFromToday({ program: { id: 'p' }, today: { block: { id: 'b1', label: 'Block 1' }, session: { exercises: [{ name: 'Banded squat', coachNote: 'n' }, { nope: 1 }, { name: 'Clam' }] } } });
    expect(rows).toEqual([{ blockId: 'b1', blockLabel: 'Block 1', exerciseName: 'Banded squat', coachNote: 'n' }, { blockId: 'b1', blockLabel: 'Block 1', exerciseName: 'Clam', coachNote: null }]);
    for (const junk of [null, undefined, 'x', {}, { today: null }, { today: { block: {}, session: { exercises: [] } } }, { today: { block: { id: 'b' }, session: {} } }]) expect(planRowsFromToday(junk)).toEqual([]);
  });
});

describe('#47 THE PROOF: coach approval is required before the client sees a change', () => {
  const suggestions = suggestUpdates(linkChanges([KNEE, HIP, HEEL], PLAN));
  it('suggestions are made for the coach, every one pending, focus first, at most the cap', () => {
    expect(suggestions.map((s) => [s.kind, s.measureId, s.status])).toEqual([['add_work', 'sls.hipDrop', 'pending'], ['move_on', 'ohs.kneeCave', 'pending'], ['film_again', 'ohs.heelLift', 'pending']]);
    expect(suggestions.length).toBeLessThanOrEqual(MAX_SUGGESTIONS);
    expect(suggestions.every((s) => s.decidedBy === null)).toBe(true);
  });
  it('a Low-trust read never suggests adding or moving on, only filming again', () => {
    const low = suggestUpdates(linkChanges([change('a', 'A', 'focus', 'low'), change('b', 'Knees cave in', 'win', 'low')], PLAN));
    expect(low).toEqual([]);
    expect(suggestUpdates(linkChanges([HEEL], PLAN)).map((s) => s.kind)).toEqual(['film_again']);
  });
  it('nothing pending is ever in the client view', () => {
    expect(clientPlanView(suggestions)).toEqual([]);
  });
  it('only a coach can approve: the client, a guardian, an admin and a nameless coach are refused, and the client view stays empty', () => {
    for (const by of [{ id: 'u1', role: 'client' }, { id: 'g1', role: 'guardian' }, { id: 'a1', role: 'admin' }, { id: '', role: 'coach' }, { id: 'x', role: 'COACH' }]) {
      const r = decideSuggestion(suggestions[0], by, 'approved');
      expect(r).toEqual({ ok: false, error: 'coach_only' });
    }
    expect(clientPlanView(suggestions)).toEqual([]);
  });
  it('a coach approves one: the client sees that one line and nothing else; a dismissed one is never seen', () => {
    const a = decideSuggestion(suggestions[0], { id: 'coach1', role: 'coach' }, 'approved');
    const d = decideSuggestion(suggestions[1], { id: 'coach1', role: 'coach' }, 'dismissed');
    if (!a.ok || !d.ok) throw new Error('a coach must be able to decide');
    const after: PlanSuggestion[] = [a.suggestion, d.suggestion, suggestions[2]];
    expect(clientPlanView(after)).toEqual([suggestions[0].clientLine]);
    expect(decideSuggestion(a.suggestion, { id: 'coach1', role: 'coach' }, 'dismissed')).toEqual({ ok: false, error: 'already_decided' });
  });
  it('a forged "approved" with no coach on it is not shown', () => {
    expect(clientPlanView([{ ...suggestions[0], status: 'approved', decidedBy: null }])).toEqual([]);
  });
  it('the athlete\'s existing plan-update route hands back approved decisions only (the path that is live today)', () => {
    const route = readFileSync(join(ROOT, 'app/api/coach/me/plan-updates/route.ts'), 'utf8');
    expect(route).toContain('clientUpdates(');
    // the one query behind it reads decisions a coach made, and never a rejected one (lib/coach/weeklyDraft/approve.test.ts proves the write side)
    const store = readFileSync(join(ROOT, 'lib/coach/weeklyDraft/store.ts'), 'utf8');
    const sql = store.slice(store.indexOf('clientUpdates:'), store.indexOf('} as const', store.indexOf('clientUpdates:')));
    expect(sql).toContain(`d."decision" IN ('approved', 'edited', 'partial')`);
    expect(sql).not.toMatch(/rejected|pending/);
    const panel = readFileSync(join(ROOT, 'components/mirror-loop/plan-links.tsx'), 'utf8');
    expect(panel).toContain('clientPlanView(');
    expect(panel).not.toMatch(/decideSuggestion|<button/);          // the athlete's panel cannot approve anything
  });
});

describe('#47 THE PROOF: no training reward changes in-game attributes', () => {
  it('real training pays a rep streak and a cosmetic streak, and the reward has no field a stat could ride in', () => {
    const r = trainingRewardFor(12, 3);
    expect(r).toEqual([{ kind: 'repStreak', days: 12 }, { kind: 'cosmeticStreak', days: 21 }]);
    for (const x of r) { expect(Object.keys(x).sort()).toEqual(['days', 'kind']); expect(TRAINING_REWARD_KINDS).toContain(x.kind); }
    expect(TRAINING_REWARD_KINDS).toEqual(['repStreak', 'cosmeticStreak']);
    expect(trainingRewardFor(0, 0)).toEqual([]);
    expect(trainingRewardFor(NaN, -2)).toEqual([]);
  });
  it('the training reward modules never import, name or write an in-game attribute', () => {
    const files = [
      'lib/mirror-loop/planLinks.ts', 'lib/mirror-loop/strainMap.ts', 'lib/mirror/screenReward.ts', 'lib/rewards/trainingKit.ts',
      ...readdirSync(join(ROOT, 'lib/training-day')).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts')).map((f) => `lib/training-day/${f}`),
    ];
    expect(files.length).toBeGreaterThanOrEqual(7);
    for (const f of files) {
      const code = readFileSync(join(ROOT, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
      expect(code, f).not.toMatch(/from '@\/lib\/creator\/(schema|hoops)\//);          // where a build's attributes live
      expect(code, f).not.toMatch(/\battributes?\b|\bhoopsBuild\b|\bsaveBuild\b|\bratings?\b|\bstatBoost\b|\battrs\b/i);
    }
    // the control: the scan does find the attribute module when pointed at it
    expect(readFileSync(join(ROOT, 'lib/creator/schema/saveBuild.ts'), 'utf8')).toMatch(/\battributes?\b/i);
  });
});
