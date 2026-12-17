// finish-p10 (NEX-07, roadmap §2.7): the AI builder's MODE vocabulary — closed (no free code: a sanitiser that keeps only the
// vocabulary), ONE undo step per applied draft, and a request that carries the description and the mode's data and nothing else.
// And the ten fixed descriptions, run OFFLINE (hand-written drafts, no model: tests/helpers/aiMode.ts) through the sanitiser, the
// compiler and the scripted bot — the pipeline the owner's real-model pass will measure.
import { describe, expect, it } from 'vitest';
import {
  AI_MODE_LIMITS, aiModeRequestBody, aiModeSystem, aiModeUser, applyModeEdits, compileAiModeEdits, describeModeEdit, modeBrief, sanitizeAiModeEdits,
} from './aiModeEdits';
import { describeMode, modeProblems, newModeDef, sanitizeModeDef } from './modeDef';
import { playWithBot, playedToEnd } from './modeBot';
import { createStack, execute, redo, undo, undoLabel } from './commands';
import { newProject, newVenue } from './doc';
import { MODE_DESCRIPTIONS, OFFLINE_DRAFTS } from '@/tests/helpers/aiMode';

const project = () => newProject('P', newVenue('Court', { spec: 'tennis', target: 'tiebreak' }), new Date('2026-12-15T00:00:00Z'));

describe('the vocabulary is closed', () => {
  it('a hostile answer: only the vocabulary survives, nothing executable or off-vocabulary is kept', () => {
    const hostile = JSON.stringify({ edits: [
      { op: 'replaceProject', project: {} },
      { op: 'eval', code: 'fetch("/api/v1/wallet",{method:"POST"})' },
      { op: 'mode', set: { reward: 1000, xp: 50, round: { shots: 1e9 }, name: '<img src=x onerror=alert(1)>Fun', __proto__: { polluted: true } } },
      { op: 'target', kind: 'bomb', at: [0, 1] },
      { op: 'target', kind: 'pop', at: [1e9, -1e9], size: 'big', points: 1e9, onHit: 'wallet.add(5)' },
      { op: 'rule', nodes: [{ id: 'a', kind: 'onHit' }, { id: 'b', kind: 'grantXp', params: { xp: 100 } }], edges: [{ from: 'a', to: 'b' }] },
      { op: 'rule', nodes: [{ id: 'a', kind: 'onHit' }, { id: 'b', kind: 'addPoints', params: { points: 5, code: 'x()' } }], edges: [{ from: 'a', to: 'b' }, { from: 'b', to: 'a' }] },
      { op: 'clear', what: 'database' },
      { op: 'row', kind: 'still', from: 'left', to: [0, 1], count: 4 },
      'a string', null, 42,
    ] });
    const { edits, dropped } = sanitizeAiModeEdits(hostile);
    expect(edits.map((e) => e.op)).toEqual(['mode', 'target', 'rule']);
    expect(dropped).toBe(9);   // replaceProject, eval, bomb, the xp rule (nothing left to do), clear database, a row from 'left', three non-objects
    const s = JSON.stringify(edits);
    expect(s).not.toMatch(/reward|xp|wallet|fetch|eval|onerror|polluted|grantXp|database|x\(\)/);
    expect(edits[0]).toEqual({ op: 'mode', set: { round: { kind: 'shots', shots: 30 }, name: 'Fun' } });
    expect(edits[1]).toMatchObject({ op: 'target', target: { kind: 'pop', at: [8, 0.2], size: 0.5, points: 100 } });
    expect(edits[2]).toMatchObject({ op: 'rule', rule: { edges: [{ from: 'a', to: 'b' }] } });   // the loop's back edge refused
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('prose, a wrong shape and junk give no edits (the panel says there was nothing to apply)', () => {
    for (const a of ['Sure! Here is a fun mode.', '{"mode":{"name":"x"}}', '', '```js\nalert(1)\n```', 12, null]) expect(sanitizeAiModeEdits(a).edits).toEqual([]);
  });

  it('caps: edits, targets (rows expanded) and rules', () => {
    const many = { edits: [
      ...Array.from({ length: 3 }, () => ({ op: 'row', kind: 'still', from: [-3, 1], to: [3, 1], count: 99 })),
      ...Array.from({ length: 9 }, () => ({ op: 'rule', nodes: [{ id: 'a', kind: 'onMiss' }, { id: 'b', kind: 'addPoints' }], edges: [{ from: 'a', to: 'b' }] })),
      ...Array.from({ length: 60 }, () => ({ op: 'mode', set: { winLine: 10 } })),
    ] };
    const { edits } = sanitizeAiModeEdits(many);
    expect(edits.filter((e) => e.op === 'target')).toHaveLength(AI_MODE_LIMITS.targets);
    expect(edits.filter((e) => e.op === 'rule')).toHaveLength(AI_MODE_LIMITS.rules);
    expect(edits.length).toBeLessThanOrEqual(AI_MODE_LIMITS.edits);
  });
});

describe('Apply is ONE undo step', () => {
  it('a first draft adds the mode in one step; Undo takes it back whole (the project as it was, key and all); Redo puts it back', () => {
    const p = project();
    const { edits } = sanitizeAiModeEdits(OFFLINE_DRAFTS[0]);
    const c = compileAiModeEdits(p, edits, MODE_DESCRIPTIONS[0])!;
    expect(c.created).toBe(true);
    expect(c.cmd.ops).toHaveLength(1);
    let s = execute(createStack(p), c.cmd);
    expect(s.past).toHaveLength(1);
    expect(undoLabel(s)).toBe(`AI mode: ${MODE_DESCRIPTIONS[0].slice(0, 48).trim()}…`);
    expect(s.doc.modes).toEqual([c.def]);
    expect(c.def.venueId).toBe(p.activeVenueId);
    s = undo(s);
    expect(s.doc).toEqual({ ...p, updatedAt: s.doc.updatedAt });
    s = redo(s);
    expect(s.doc.modes).toEqual([c.def]);
  });

  it('a second draft patches the same mode in one more step; Undo goes back to the first draft exactly', () => {
    const p = project();
    const first = compileAiModeEdits(p, sanitizeAiModeEdits(OFFLINE_DRAFTS[0]).edits, 'one')!;
    let s = execute(createStack(p), first.cmd);
    const second = compileAiModeEdits(s.doc, sanitizeAiModeEdits(OFFLINE_DRAFTS[6]).edits, 'two')!;
    expect(second.created).toBe(false);
    expect(second.def.id).toBe(first.def.id);
    s = execute(s, second.cmd);
    expect(s.past).toHaveLength(2);
    expect(s.doc.modes![0].targets.length).toBe(first.def.targets.length + 4);   // the second draft ADDS (no clear in it)
    s = undo(s);
    expect(s.doc.modes).toEqual([first.def]);
  });

  it('a draft that changes nothing is no step at all', () => {
    const p = project();
    const first = compileAiModeEdits(p, [{ op: 'mode', set: { winLine: 30 } }], 'x')!;
    const s = execute(createStack(p), first.cmd);
    expect(compileAiModeEdits(s.doc, [{ op: 'mode', set: { winLine: 30 } }], 'x')).toBeNull();
    expect(compileAiModeEdits(s.doc, [], 'x')).toBeNull();
  });

  it('the compiled mode is what the import path would let in (sanitised again)', () => {
    const def = applyModeEdits(null, [{ op: 'mode', set: { board: { halfW: 1, height: 1 } } }, { op: 'target', target: { kind: 'still', at: [7, 4], size: 0.5, points: 10 } }]);
    expect(def.targets[0].at).toEqual([1, 1]);
    expect(sanitizeModeDef(JSON.parse(JSON.stringify(def)))).toEqual(def);
  });
});

describe('the request carries the description and the mode data, nothing else', () => {
  it('the browser body has exactly two keys: the description and the mode', () => {
    const m = newModeDef('M', 'venue_1', 'mode_1');
    expect(Object.keys(JSON.parse(aiModeRequestBody('a fun one', m)))).toEqual(['description', 'mode']);
    expect(JSON.parse(aiModeRequestBody('a fun one', null))).toEqual({ description: 'a fun one', mode: null });
  });

  it('the model hears the description and the mode brief only: no id, no venue, no account', () => {
    const m = applyModeEdits(null, sanitizeAiModeEdits(OFFLINE_DRAFTS[2]).edits, 'venue_secret');
    const user = aiModeUser('slide it', m);
    expect(user).toBe(`Mode now: ${JSON.stringify(modeBrief(m))}\nCreator describes: slide it`);
    expect(user).not.toContain(m.id);
    expect(user).not.toContain('venue_secret');
    expect(Object.keys(modeBrief(m)).sort()).toEqual(['archetype', 'board', 'combo', 'distance', 'name', 'round', 'rules', 'targets', 'winLine']);
    expect(aiModeSystem()).toMatch(/JSON ONLY/);
    expect(aiModeSystem()).not.toMatch(/xp|wallet|reward|coins|credits/i);
  });
});

describe('the ten fixed descriptions, OFFLINE (hand-written drafts, no model)', () => {
  const rows = MODE_DESCRIPTIONS.map((description, i) => {
    const s = sanitizeAiModeEdits(OFFLINE_DRAFTS[i]);
    const c = compileAiModeEdits(project(), s.edits, description);
    const run = c ? playWithBot(c.def, 7) : null;
    return { n: i + 1, edits: s.edits.length, dropped: s.dropped, mode: c ? describeMode(c.def) : '-', problems: c ? modeProblems(c.def) : ['no draft'], result: run?.result ?? null };
  });
  const passes = rows.filter((r) => r.result && playedToEnd(r.result));

  it('at least 8 of 10 sanitise and play to the end (offline: 9 — draft 9 is the wrong-shape control)', () => {
    console.info(`[mode-drafts OFFLINE] ${passes.length}/10 sanitised and played to the end\n${rows.map((r) => `  ${r.n}. ${r.result ? `${r.result.reason} ${r.result.score} pts ${r.result.won ? 'won' : 'lost'} ${r.result.hits}/${r.result.shots}` : 'NO DRAFT'} | ${r.mode}${r.problems.length ? ` | publish: ${r.problems.join(' ')}` : ''}`).join('\n')}`);
    expect(passes.length).toBeGreaterThanOrEqual(8);
    expect(passes.map((r) => r.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 10]);
    expect(rows[8].result).toBeNull();
  });

  it('every passing draft is practice only, and the review list describes each edit in words', () => {
    for (const r of passes) expect(r.result).toMatchObject({ practice: true, rewards: 'none' });
    const lines = sanitizeAiModeEdits(OFFLINE_DRAFTS[7]).edits.map(describeModeEdit);
    expect(lines[0]).toBe('Mode: name “Last Shot” · 8 shots · win at 70');
    expect(lines.at(-1)).toMatch(/^Rule “Final”: when Shots left \(1\) → Show a result line \(LAST SHOT, info\), Spawn a target/);
  });

  it('the publish check names the one draft whose win line no hit can reach (draft 2: four pop targets, 70 at most against 80)', () => {
    expect(rows.filter((r) => r.problems.length).map((r) => r.n)).toEqual([2, 9]);
  });
});

describe('the wire: the panel sanitises the route\'s answer again, and that changes nothing', () => {
  // the route answers with the SANITISED edits (targets and rules nested: { op: 'target', target }, { op: 'rule', rule }); the
  // panel does not trust the wire and sanitises it again. Found by the rig (finish-p10): the second pass read only the model's
  // flat shape, so every target fell back to the default spot and every rule was dropped.
  it('sanitising twice gives the same edits, for all ten offline drafts', () => {
    OFFLINE_DRAFTS.forEach((draft, i) => {
      const once = sanitizeAiModeEdits(draft);
      const wire = JSON.parse(JSON.stringify({ edits: once.edits, dropped: once.dropped }));
      const twice = sanitizeAiModeEdits(wire);
      expect(twice.edits, `draft ${i + 1}`).toEqual(once.edits);
      expect(twice.dropped, `draft ${i + 1}`).toBe(0);
    });
  });
  it('draft 1 through the wire keeps its row: five targets across the board, not five on one spot', () => {
    const wire = JSON.parse(JSON.stringify(sanitizeAiModeEdits(OFFLINE_DRAFTS[0])));
    const xs = sanitizeAiModeEdits(wire).edits.flatMap((e) => (e.op === 'target' ? [e.target.at[0]] : []));
    expect(xs).toEqual([-3, -1.5, 0, 1.5, 3]);
  });
  it('a rule survives the wire (draft 7 has one)', () => {
    const wire = JSON.parse(JSON.stringify(sanitizeAiModeEdits(OFFLINE_DRAFTS[6])));
    expect(sanitizeAiModeEdits(wire).edits.filter((e) => e.op === 'rule')).toHaveLength(1);
  });
});
