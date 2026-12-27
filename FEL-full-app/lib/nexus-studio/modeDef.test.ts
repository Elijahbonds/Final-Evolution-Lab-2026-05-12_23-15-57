// finish-p10 (NEX-07): the mode format — untrusted in, a mode out. Mutation tests as every Studio round has done: unknown kinds
// dropped, every number clamped, text capped, rule loops refused; the copied tuned numbers held to their sources; a mode with
// nothing to do refused with a reason; the project document and the undo stack carry modes exactly.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MODE_DEF_KIND, MODE_LIMITS, PLACE_CORE, describeMode, modeProblems, newModeDef, sanitizeModeDef, type StudioModeDef } from './modeDef';
import { RULE_LIMITS, describeRule, sanitizeRuleGraph } from './modeRules';
import { newProject, newVenue, parseProject, sanitizeProject, serializeProject } from './doc';
import { createStack, execute, redo, undo } from './commands';

const ROOT = join(__dirname, '..', '..');
const src = (p: string) => readFileSync(join(ROOT, p), 'utf8');

describe('the copied tuned numbers stay the penalty\'s and the meter\'s (they are copied, not imported, to keep the format pure)', () => {
  it('each PLACE_CORE number matches its source line', () => {
    expect(src('lib/babylon/modes/aimSwingCore.ts')).toContain(`export const POWER_METER_RATE = ${PLACE_CORE.meterRate};`);
    const pk = src('lib/babylon/core/PenaltyKick.ts');
    expect(pk).toContain(`return ${PLACE_CORE.speedBase} + Math.max(0, Math.min(1, power01)) * ${PLACE_CORE.speedPerPower};`);
    expect(pk).toContain(`export const OVER_BAR_FROM = ${PLACE_CORE.overFrom};`);
    expect(pk).toContain(`* ${PLACE_CORE.overLiftDeg} * Math.PI) / 180`);
    expect(pk).toContain(`(((opts.rand ?? 0.5) - 0.5) * 2) * ${PLACE_CORE.wobbleSpread}`);
    expect(pk).toContain(`export const BALL_R = ${PLACE_CORE.ballR};`);
    expect(pk).toContain(`export const GOAL = { halfW: ${PLACE_CORE.boardHalfW}, barY: ${PLACE_CORE.boardHeight}, z: ${PLACE_CORE.distance}, postR: 0.06 } as const;`);
    expect(src('lib/babylon/modes/precisionModes.ts')).toContain(`const wobble = (1 - p) * ${PLACE_CORE.wobblePerMissingPower} + feints * FEINT_WOBBLE;`);
  });
});

describe('sanitizeModeDef: untrusted → a mode', () => {
  it('a fresh mode round-trips unchanged', () => {
    const m = newModeDef('Mine', 'venue_1', 'mode_1');
    expect(sanitizeModeDef(JSON.parse(JSON.stringify(m)))).toEqual(m);
  });

  it('refuses what is not a mode: not an object, another kind, a newer version, an archetype this Studio does not have', () => {
    for (const bad of [null, 7, 'mode', [], { kind: 'nexus-studio-project' }, { version: 2 }, { archetype: 'kartRace' }]) expect(sanitizeModeDef(bad), JSON.stringify(bad)).toBeNull();
  });

  it('drops unknown target kinds, clamps every number, caps text, makes ids unique', () => {
    const m = sanitizeModeDef({
      kind: MODE_DEF_KIND, id: 'm1', name: '<script>x</script>\u0007Fun' + 'x'.repeat(200),
      params: { round: { kind: 'shots', shots: 9999 }, combo: { every: -4, bonus: 1e9 }, winLine: -50, distance: 'far', board: { halfW: 100, height: 0 } },
      targets: [
        { id: 'a', kind: 'still', at: [99, -5], size: 50, points: -3 },
        { id: 'a', kind: 'pop', at: [0, 1], pop: { up: 50, cycle: 2, offset: -1 } },
        { kind: 'teleport', at: [0, 1] },
        { kind: 'path', at: [1, 1], path: { to: [-99, 99], seconds: 0 } },
        'not a target',
        ...Array.from({ length: 40 }, () => ({ kind: 'still', at: [0, 1] })),
      ],
    })!;
    expect(m.name.length).toBeLessThanOrEqual(MODE_LIMITS.name);
    expect(m.name).not.toMatch(/[<>\u0007]/);
    expect(m.params.round).toEqual({ kind: 'shots', shots: 30 });
    expect(m.params.combo).toEqual({ every: 2, bonus: 100 });
    expect(m.params.winLine).toBe(0);
    expect(m.params.distance).toBe(PLACE_CORE.distance);
    expect(m.params.board).toEqual({ halfW: 8, height: 1 });
    expect(m.targets).toHaveLength(MODE_LIMITS.targets);
    expect(m.targets.map((t) => t.kind)).not.toContain('teleport');
    expect(new Set(m.targets.map((t) => t.id)).size).toBe(m.targets.length);
    const [a, pop, path] = m.targets;
    expect(a).toEqual({ id: 'a', kind: 'still', at: [8, 0.2], size: 1.5, points: 1 });
    expect(pop.pop).toEqual({ up: 2, cycle: 2, offset: 0 });   // up never longer than its cycle
    expect(path.path).toEqual({ to: [-8, 1], seconds: 1 });    // inside the board
    for (const t of m.targets) {
      expect(Math.abs(t.at[0])).toBeLessThanOrEqual(m.params.board.halfW);
      expect(t.at[1]).toBeGreaterThanOrEqual(0.2);
      expect(t.at[1]).toBeLessThanOrEqual(m.params.board.height);
    }
  });

  it('a clock round reads seconds, clamped', () => {
    expect(sanitizeModeDef({ params: { round: { kind: 'clock', seconds: 2 } } })!.params.round).toEqual({ kind: 'clock', seconds: 10 });
    expect(sanitizeModeDef({ params: { round: { seconds: 999 } } })!.params.round).toEqual({ kind: 'clock', seconds: 180 });
  });

  it('rules: unknown node kinds dropped, params per spec, LOOPS REFUSED, a graph that does nothing dropped, capped', () => {
    const loop = {
      name: 'loop', nodes: [
        { id: 'e', kind: 'onHit', params: { kind: 'pop' } },
        { id: 'c1', kind: 'compare', params: { value: 'wallet', op: '>=', to: 1e9 } },
        { id: 'c2', kind: 'chance', params: { p: 7 } },
        { id: 'a', kind: 'addPoints', params: { points: 1e6 } },
        { id: 'x', kind: 'eval', params: { code: 'fetch("/api/v1/wallet")' } },
        { id: 'r', kind: 'reward', params: { xp: 100 } },
      ],
      edges: [{ from: 'e', to: 'c1' }, { from: 'c1', to: 'c2' }, { from: 'c2', to: 'c1' }, { from: 'c2', to: 'a' }, { from: 'a', to: 'e' }, { from: 'e', to: 'x' }],
    };
    const m = sanitizeModeDef({ id: 'mode_rules', rules: [loop, { nodes: [{ id: 'e', kind: 'onMiss' }] }, ...Array.from({ length: 20 }, () => loop)] })!;
    expect(m.rules).toHaveLength(RULE_LIMITS.graphs);
    const g = m.rules[0];
    expect(g.nodes.map((n) => n.kind)).toEqual(['onHit', 'compare', 'chance', 'addPoints']);
    expect(g.edges).toEqual([{ from: 'e', to: 'c1' }, { from: 'c1', to: 'c2' }, { from: 'c2', to: 'a' }]);   // the back edge and action → event refused
    expect(g.nodes[1].params).toEqual({ value: 'score', op: '>=', to: 10000 });
    expect(g.nodes[2].params).toEqual({ p: 1 });
    expect(g.nodes[3].params).toEqual({ points: 100 });
    expect(JSON.stringify(m, (k, v) => (k === 'id' || k === 'venueId' ? undefined : v))).not.toMatch(/wallet|fetch|reward|xp/);   // ids are random letters: one can spell xp
    expect(describeRule(g)).toBe('when Target hit (pop), if Compare (score, >=, 10000) and Chance (1) → Add points (100)');
  });

  it('the same input sanitises to the same output (ids minted from position, not at random)', () => {
    const raw = { rules: [{ nodes: [{ kind: 'onMiss' }, { kind: 'addPoints' }], edges: [] }], targets: [{ kind: 'still' }, { kind: 'pop' }] };
    const a = sanitizeModeDef({ ...raw, id: 'm' }), b = sanitizeModeDef({ ...raw, id: 'm' });
    expect(a).toEqual(b);
    expect(sanitizeRuleGraph({ nodes: [{ kind: 'onMiss' }, { kind: 'addPoints' }], edges: [{ from: undefined, to: undefined }] })).toBeNull();
  });
});

describe('a mode with nothing to do is refused with a reason (roadmap §2.6)', () => {
  const base = (x: Partial<StudioModeDef>): StudioModeDef => ({ ...newModeDef('m', undefined, 'm'), ...x });
  it('no targets and no rule that spawns one; no win line and nothing to clear', () => {
    const empty = base({ params: { ...newModeDef().params, winLine: 0 } });
    expect(modeProblems(empty)).toHaveLength(2);
    expect(modeProblems(empty)[0]).toMatch(/nothing to shoot at/);
  });
  it('a win line no hit can reach (shots round, no rule adding points)', () => {
    const m = base({ targets: [{ id: 't', kind: 'still', at: [0, 1], size: 0.5, points: 10 }] });
    expect(modeProblems(m)).toEqual(['The win line (50) is more than the targets and combos can ever score (10).']);
  });
  it('a mode with something to do passes; a rule that spawns counts as something', () => {
    const ok = base({ params: { ...newModeDef().params, winLine: 20 }, targets: [{ id: 't', kind: 'still', at: [0, 1], size: 0.5, points: 10 }, { id: 'u', kind: 'still', at: [1, 1], size: 0.5, points: 10 }] });
    expect(modeProblems(ok)).toEqual([]);
    const spawner = sanitizeModeDef({ rules: [{ nodes: [{ id: 'e', kind: 'onRoundStart' }, { id: 's', kind: 'spawnTarget' }], edges: [{ from: 'e', to: 's' }] }] })!;
    expect(modeProblems(spawner)).toEqual([]);
    expect(describeMode(ok)).toBe('10 shots · 2 targets · combo 3 → +10 · win at 20 · 0 rules');
  });
});

describe('the project carries modes (optional, as stamps: no version bump)', () => {
  const project = () => newProject('P', newVenue('Court', { spec: 'tennis', target: 'tiebreak' }), new Date('2026-12-15T00:00:00Z'));

  it('a project without modes reads and writes exactly as before (no key)', () => {
    const p = project();
    const r = sanitizeProject(JSON.parse(serializeProject(p)), new Date('2026-12-15T00:00:00Z'));
    expect(r.ok && r.project).toEqual(p);
    expect(r.ok && 'modes' in r.project).toBe(false);
  });

  it('modes survive a save and a load, sanitised; a bad one is dropped and counted; a venue id the project lacks is cleared', () => {
    const p = project();
    const good = newModeDef('Good', p.venues[0].id, 'mode_good');
    const r = parseProject(JSON.stringify({ ...p, modes: [good, { archetype: 'nope' }, { ...newModeDef('Orphan', 'venue_gone', 'mode_o') }] }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.project.modes).toHaveLength(2);
    expect(r.project.modes![0]).toEqual(good);
    expect(r.project.modes![1].venueId).toBeUndefined();
    expect(r.dropped).toBe(1);
  });

  it('addMode / patchMode / removeMode are exact on the undo stack (one step each)', () => {
    const p = project();
    let s = createStack(p);
    const m = newModeDef('First', p.venues[0].id, 'mode_1');
    s = execute(s, { label: 'add', ops: [{ op: 'addMode', mode: m }] });
    expect(s.doc.modes).toEqual([m]);
    s = execute(s, { label: 'patch', ops: [{ op: 'patchMode', id: 'mode_1', patch: { name: 'Second', targets: [{ id: 't0', kind: 'still', at: [0, 1], size: 0.5, points: 10 }] } }] });
    expect(s.doc.modes![0].name).toBe('Second');
    expect(s.past).toHaveLength(2);
    s = undo(s);
    expect(s.doc.modes).toEqual([m]);
    s = undo(s);
    expect('modes' in s.doc).toBe(false);   // the first add undone: the project is as it was, key and all
    s = redo(redo(s));
    expect(s.doc.modes![0].name).toBe('Second');
    s = execute(s, { label: 'remove', ops: [{ op: 'removeMode', id: 'mode_1' }] });
    expect('modes' in s.doc).toBe(false);
    s = undo(s);
    expect(s.doc.modes![0].name).toBe('Second');
    expect(() => execute(s, { label: 'x', ops: [{ op: 'patchMode', id: 'mode_1', patch: { id: 'other' } as never }] })).toThrow(/cannot change/);
  });
});
