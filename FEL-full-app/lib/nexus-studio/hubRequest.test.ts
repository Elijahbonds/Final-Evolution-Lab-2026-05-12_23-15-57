// NEXUS ⇄ HUB: the request envelope, the review and its reasons (docs/NEXUS-HUB.md). No model, no network, no DOM.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createStack, execute, undo, redo, applyOps } from './commands';
import { newProject, newVenue, parseProject, serializeProject, LIMITS, type StudioProject } from './doc';
import { AI_LIMITS } from './aiEdits';
import { AI_MODE_LIMITS, compileAiModeEdits, sanitizeAiModeEdits } from './aiModeEdits';
import { PLAYTEST_TARGETS } from './targets';
import {
  HUB_LIMITS, HUB_MODE_TARGETS, HUB_VENUE_TARGETS, NO_PUBLISH, hubDraft, hubDraftProject, hubPaste, hubReviewText, hubText,
  parseHubRequest, reviewHubRequest, type HubRequest,
} from './hubRequest';

const ROOT = join(__dirname, '..', '..');
const tiebreak = (): StudioProject => newProject('P', newVenue('Center Court remix', { spec: PLAYTEST_TARGETS.tiebreak.spec, target: 'tiebreak' }), new Date('2026-12-25T00:00:00Z'));
const env = (over: Record<string, unknown> = {}) => ({ nexusRequest: 1, kind: 'venue', title: 'Night court', target: 'tiebreak', edits: [{ op: 'venue', set: { mood: 'nightGame' } }], ...over });
const req = (over: Record<string, unknown> = {}): HubRequest => { const p = parseHubRequest(JSON.stringify(env(over))); if (!p.ok) throw new Error(p.error); return p.request; };
const whys = (issues: Array<{ what: string; where: string; why: string }>) => issues.map((i) => `${i.what} ${i.where}: ${i.why}`);

describe('parseHubRequest', () => {
  it('reads the raw JSON, and a chat reply with one fenced json block', () => {
    const raw = parseHubRequest(JSON.stringify(env()));
    expect(raw.ok && raw.request).toMatchObject({ nexusRequest: 1, kind: 'venue', title: 'Night court', target: 'tiebreak' });
    const prose = parseHubRequest(`Sure, here it is.\n\n\`\`\`json\n${JSON.stringify(env(), null, 2)}\n\`\`\`\n\nPaste it into the Studio.`);
    expect(prose.ok && prose.request.edits).toEqual([{ op: 'venue', set: { mood: 'nightGame' } }]);
    // a fence with no language, and a reply whose other fenced block is not a request
    expect(parseHubRequest(`x\n\`\`\`\n${JSON.stringify(env())}\n\`\`\``).ok).toBe(true);
    expect(parseHubRequest(`\`\`\`json\n{"a":1}\n\`\`\`\nand\n\`\`\`json\n${JSON.stringify(env())}\n\`\`\``).ok).toBe(true);
    // an agent that forgot the fence: the outermost braces
    expect(parseHubRequest(`Here: ${JSON.stringify(env())} — done`).ok).toBe(true);
  });
  it('refuses, with the reason: no JSON, not a request, two requests, a wrong version, kind or target, no edits, too long', () => {
    const err = (t: unknown) => { const p = parseHubRequest(t); return p.ok ? 'OK' : p.error; };
    expect(err('hello there')).toMatch(/^no JSON found/);
    expect(err('')).toMatch(/^nothing to read/);
    expect(err('{"edits":[]}')).toMatch(/no "nexusRequest" field/);
    expect(err(`\`\`\`json\n${JSON.stringify(env())}\n\`\`\`\n\`\`\`json\n${JSON.stringify(env())}\n\`\`\``)).toMatch(/^2 requests in one reply/);
    expect(err(JSON.stringify(env({ nexusRequest: 2 })))).toMatch(/newer request \(version 2\)/);
    expect(err(JSON.stringify(env({ nexusRequest: '1' })))).toMatch(/unknown request version/);
    expect(err(JSON.stringify(env({ kind: 'court' })))).toMatch(/unknown kind \(court\).*no Nexus format yet/);
    expect(err(JSON.stringify(env({ kind: 'monster' })))).toMatch(/unknown kind/);
    expect(err(JSON.stringify(env({ target: 'threepoint' })))).toMatch(/unknown target \(threepoint\): a venue request names one of tiebreak, football, volleyball, derby/);
    expect(err(JSON.stringify(env({ target: '__proto__' })))).toMatch(/unknown target/);
    expect(err(JSON.stringify(env({ target: 'constructor' })))).toMatch(/unknown target/);
    expect(err(JSON.stringify(env({ kind: 'mode', target: 'tiebreak' })))).toMatch(/a mode request names one of targetAttack/);
    expect(err(JSON.stringify(env({ edits: 'all of them' })))).toMatch(/no "edits" list/);
    expect(err('x'.repeat(HUB_LIMITS.text + 1))).toMatch(/^too long/);
  });
  it('never throws, whatever it is handed', () => {
    for (const x of [undefined, null, 7, {}, [], () => 1, '{', '```json\n{{{\n```', '\u0000', '[1,2,3]', 'null', '{"nexusRequest":1}', JSON.stringify({ nexusRequest: 1, kind: 'venue', target: 'tiebreak', edits: [null, 1, 'x', [], { op: {} }] })]) {
      expect(() => parseHubRequest(x)).not.toThrow();
      expect(() => hubPaste(x, tiebreak())).not.toThrow();
    }
  });
  it('the targets are the Studio’s own lists: four venues, one game archetype', () => {
    expect(HUB_VENUE_TARGETS).toEqual(['tiebreak', 'football', 'volleyball', 'derby']);
    expect(HUB_MODE_TARGETS).toEqual(['targetAttack']);
  });
  it('a title or note with markup or a refused word is not used, and says so; an extra envelope key is listed; publish is refused', () => {
    const p = parseHubRequest(JSON.stringify(env({ title: '<img src=x onerror=alert(1)>', note: 'ok <b>', publish: true, approvedBy: 'elijah', tool: 'bash', deployNow: 1 })));
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    expect(p.request.title).toBe('Hub venue request');
    expect(p.request.note).toBeUndefined();
    expect(whys(p.issues)).toEqual([
      'refused title: markup is not allowed in a name or a line (no HTML): called “Hub venue request” instead',
      'refused note: markup is not allowed in a name or a line (no HTML): the note is left out',
      `refused envelope "publish": ${NO_PUBLISH}`,
      `refused envelope "approvedBy": ${NO_PUBLISH}`,
      'ignored envelope "tool": not part of a request: only nexusRequest, kind, title, target, note and edits are read',
      `refused envelope "deployNow": ${NO_PUBLISH}`,
    ]);
    expect(hubText('  Night\u0000 court\n ', 60)).toEqual({ text: 'Night court' });
    expect(hubText('shit court', 60)).toMatchObject({ problem: expect.stringMatching(/a word that is not allowed/) });
    expect(hubText(7, 60)).toBeNull();
  });
});

describe('reviewHubRequest: a venue request', () => {
  it('lands in the open venue when it is the target’s; one command; execute and undo are exact', () => {
    const doc = tiebreak();
    const r = reviewHubRequest(req({ edits: [
      { op: 'venue', set: { mood: 'nightGame', weather: 'night' } },
      { op: 'row', item: 'fixture:flood', from: [-12, -16], to: [12, -16], count: 3, yaw: 0, set: { height: 16 } },
      { op: 'stamp', stamp: 'stamp:bleacherPair', at: [0, -18], yaw: 0 },
    ] }), doc);
    expect(r.ok).toBe(true);
    expect(r.lands).toBe('the venue “Center Court remix” (Tiebreak)');
    expect(r.issues).toEqual([]);
    expect(r.applied[0]).toBe('Venue: mood nightGame · weather night');
    expect(r.applied).toHaveLength(5);
    expect(r.cmd!.label).toBe('Hub: Night court');
    const s0 = createStack(doc);
    const s1 = execute(s0, r.cmd!);
    expect(s1.past).toHaveLength(1);                                   // ONE undo step
    expect(s1.doc.venues[0].mood).toBe('nightGame');
    expect(s1.doc.venues[0].objects.length).toBeGreaterThanOrEqual(5);
    const back = undo(s1);
    expect(JSON.stringify({ ...back.doc, updatedAt: '' })).toBe(JSON.stringify({ ...doc, updatedAt: '' }));   // undo takes it back whole
    expect(redo(back).doc.venues[0].objects).toHaveLength(s1.doc.venues[0].objects.length);
  });
  it('another target: the project’s venue of that target if it has one, else a new venue — in the same undo step', () => {
    const doc = tiebreak();
    const r = reviewHubRequest(req({ target: 'volleyball', title: 'Beach night' }), doc);
    expect(r.lands).toBe('a new venue over Volleyball, “Beach night”');
    expect(r.cmd!.ops.slice(0, 2).map((o) => o.op)).toEqual(['addVenue', 'setActiveVenue']);
    const s1 = execute(createStack(doc), r.cmd!);
    expect(s1.doc.venues).toHaveLength(2);
    expect(s1.doc.venues[1]).toMatchObject({ name: 'Beach night', mood: 'nightGame', base: { spec: 'volleyball', target: 'volleyball' } });
    expect(s1.doc.activeVenueId).toBe(s1.doc.venues[1].id);
    const back = undo(s1);
    expect(back.doc.venues).toHaveLength(1);
    expect(back.doc.activeVenueId).toBe(doc.activeVenueId);
    // now the project HAS a volleyball venue that is not the open one: the request goes there and opens it
    const two = { ...s1.doc, activeVenueId: doc.activeVenueId };
    const r2 = reviewHubRequest(req({ target: 'volleyball', edits: [{ op: 'venue', set: { mood: 'dusk' } }] }), two);
    expect(r2.lands).toBe('the venue “Beach night” (Volleyball)');
    expect(r2.cmd!.ops.map((o) => o.op)).toEqual(['setActiveVenue', 'patchVenue']);
    // a full project with no venue of that target refuses rather than replacing one
    const full = { ...doc, venues: Array.from({ length: LIMITS.venues }, (_, i) => ({ ...doc.venues[0], id: `v${i}` })), activeVenueId: 'v0' };
    const r3 = reviewHubRequest(req({ target: 'derby' }), full);
    expect(r3.ok).toBe(false);
    expect(whys(r3.issues)[0]).toMatch(/^refused target: the project has no Derby venue and is full \(24 venues\)/);
  });
  it('everything dropped, clamped, ignored or refused is listed with its reason — nothing is silent', () => {
    const doc = tiebreak();
    const r = reviewHubRequest(req({ edits: [
      { op: 'venue', set: { mood: 'nightGame', weather: 'hurricane', fov: 3, published: true, name: '<script>alert(1)</script>', sky: { top: '#000000', bottom: '#111111', fog: '#222222', sun: '#ffffff', ambient: 9 } } },
      { op: 'row', item: 'fixture:flood', from: [-900, -16], to: [10, -16], count: 99, yaw: 0, set: { height: 500, rows: 3, color: 'red', onclick: 'x' } },
      { op: 'place', item: 'meshy:hoop', at: [0, 0] },
      { op: 'place', item: 'spec:banner', at: [0, -15, 0], scale: 400, name: 'fuck this' },
      { op: 'place', item: 'spec:banner' },
      { op: 'publish', venue: 'all' },
      { op: 'eval', code: 'process.exit()' },
      'rm -rf /',
      { op: 'clear', type: 'everything' },
      { op: 'script', name: 'x', nodes: [{ id: 'a', kind: 'onScore' }], edges: [] },
      { op: 'script', name: 'Cheer', nodes: [{ id: 'a', kind: 'onScore', params: { side: 'me' } }, { id: 'b', kind: 'banner', params: { text: '<b>shit</b>', tone: 'you' } }, { id: 'z', kind: 'fetchUrl' }], edges: [{ from: 'a', to: 'b' }, { from: 'b', to: 'a' }] },
      { op: 'cast', slot: 'player', character: 'Nobody Here' },
      { op: 'cast', slot: 'referee', character: 'x' },
      { op: 'stamp', stamp: 'No Such Stamp', at: [0, 0] },
      { op: 'stamp', at: [0, 0] },
    ] }), doc);
    expect(r.ok).toBe(true);
    expect(whys(r.issues)).toEqual([
      'dropped edit 1 (venue): weather: value not understood (hurricane)',
      'ignored edit 1 (venue): "fov" is not a setting a request can change',
      `refused edit 1 (venue): ${NO_PUBLISH}`,
      'clamped edit 1 (venue): sky ambient 9 is out of range: set to 2',
      'clamped edit 2 (row): from x -900 is out of range: set to -80',
      'clamped edit 2 (row): count 99 is out of range: set to 16',
      'clamped edit 2 (row): height 500 is out of range: set to 40',
      'ignored edit 2 (row): rows does not apply to fixture:flood',
      'dropped edit 2 (row): color: value not understood (red) — colours are "#rrggbb"',
      'ignored edit 2 (row): "onclick" is not a field a request can set on a placed item',
      'dropped edit 3 (place): no catalog item (meshy:hoop): only the listed catalog ids can be placed',
      'clamped edit 4 (place): scale 400 is out of range: set to 4',
      'dropped edit 5 (place): no position: "at" is [x, z] in metres',
      `refused edit 6: ${NO_PUBLISH}`,
      'dropped edit 7: unknown op (eval): the venue vocabulary has venue, place, row, clear, script, cast, stamp',
      'dropped edit 8: not an edit: each edit is an object with an "op"',
      'dropped edit 9 (clear): unknown type (everything)',
      'dropped edit 10 (script): not a script: it needs at least one event, one action and an allowed edge between kinds the script vocabulary has',
      'dropped edit 11 (script): 1 node(s) the script vocabulary does not have (or past its limit) were left out',
      'dropped edit 11 (script): 1 edge(s) that are not allowed (or would loop) were left out',
      'dropped edit 13 (cast): not a cast: it needs slot "player" or "crowd" and a character’s name',
      'dropped edit 15 (stamp): not a stamp: it needs a stamp’s name or id and "at": [x, z]',
      'refused edit 1 (venue): venue name: markup is not allowed in a name or a line (no HTML) — the venue keeps its name',
      'refused edit 4 (place): object name: a word that is not allowed (“fuck”) — it takes the catalog’s name',
      'refused edit 11 (script): script text: markup is not allowed in a name or a line (no HTML) — the script is left out',
      'dropped edit 12 (cast): no single character called “Nobody Here” in this project — left out',
      'dropped edit 14 (stamp): no single stamp called “No Such Stamp” on the shelf — left out',
    ]);
    // what is left is real, and none of the refused text is anywhere in the command
    const after = applyOps(doc, r.cmd!.ops).doc;
    const text = JSON.stringify(r.cmd);
    for (const bad of ['script>', 'fuck', 'shit', 'alert', 'onclick', 'published', 'eval', 'rm -rf', 'process.exit']) expect(text).not.toContain(bad);
    expect(after.venues[0].objects).toHaveLength(17);              // 16 floods and the banner
    expect(after.venues[0].name).not.toContain('<');
    expect(after.scripts).toEqual([]);
  });
  it('the limits hold, and each thing over them is listed: 40 edits, 80 placed, 4 scripts, 6 stamps; the raw list is capped', () => {
    const rows = Array.from({ length: 7 }, () => ({ op: 'row', item: 'spec:lamp', from: [-20, -20], to: [20, -20], count: 16, yaw: 0 }));
    const r = reviewHubRequest(req({ edits: rows }), tiebreak());
    const places = r.cmd!.ops.filter((o) => o.op === 'addObject').length;
    expect(places).toBeLessThanOrEqual(AI_LIMITS.placed);
    expect(places).toBe(32);                                       // two rows fit under 40 edits; the third would pass it
    expect(whys(r.issues).filter((w) => /more than 40 edits in one request: split the ask/.test(w))).toHaveLength(5);
    const stamps = Array.from({ length: 8 }, (_, i) => ({ op: 'stamp', stamp: 'stamp:lanternString', at: [0, -20 - i] }));
    const rs = reviewHubRequest(req({ edits: stamps }), tiebreak());
    expect(whys(rs.issues).filter((w) => /more than 6 stamps/.test(w))).toHaveLength(2);
    const many = Array.from({ length: HUB_LIMITS.rawEdits + 30 }, () => ({ op: 'nope' }));
    const rm = reviewHubRequest(req({ edits: many }), tiebreak());
    expect(rm.ok).toBe(false);
    expect(rm.issues[0]).toEqual({ what: 'dropped', where: 'edits', why: '30 edit(s) past the first 120 were not read: split the ask into several requests' });
    expect(rm.issues.length).toBeLessThanOrEqual(HUB_LIMITS.issues);
  });
  it('nothing valid: no command, and the review says so; a request that changes nothing is not an addition', () => {
    const none = reviewHubRequest(req({ edits: [{ op: 'publish' }, { op: 'place', item: 'nope', at: [0, 0] }] }), tiebreak());
    expect(none.ok).toBe(false);
    expect(none.cmd).toBeNull();
    expect(hubReviewText(none)).toMatch(/WILL APPLY: nothing\.[\s\S]*RESULT: nothing valid remains\. Nothing to apply\.$/);
    const doc = tiebreak();
    const same = reviewHubRequest(req({ edits: [{ op: 'venue', set: { mood: doc.venues[0].mood } }] }), doc);
    expect(same.ok).toBe(false);
    expect(whys(same.issues)).toEqual(['warning request: nothing would change: the venue already stands this way']);
    // a new venue with nothing valid in it is not made
    expect(reviewHubRequest(req({ target: 'derby', edits: [{ op: 'nope' }] }), tiebreak()).cmd).toBeNull();
  });
});

describe('reviewHubRequest: a made-game request', () => {
  const game = (edits: unknown[], over: Record<string, unknown> = {}) => req({ kind: 'mode', target: 'targetAttack', title: 'Corner Pockets', edits, ...over });
  const good = [
    { op: 'mode', set: { name: 'Corner Pockets', round: { shots: 12 }, combo: { every: 3, bonus: 15 }, winLine: 80 } },
    { op: 'row', kind: 'still', from: [-2.7, 0.6], to: [2.7, 0.6], count: 4, size: 0.55, points: 10 },
    { op: 'target', kind: 'pop', at: [3.1, 2], size: 0.35, points: 25, pop: { up: 2.5, cycle: 4, offset: 0 } },
    { op: 'rule', name: 'Hot streak', nodes: [{ id: 'a', kind: 'onCombo', params: { count: 3 } }, { id: 'b', kind: 'showResult', params: { text: 'HOT STREAK!', tone: 'good' } }], edges: [{ from: 'a', to: 'b' }] },
  ];
  it('a new game: one addMode, sanitised, playable, with the test bot’s rounds on the drafts suite’s two seeds', () => {
    const doc = tiebreak();
    const r = reviewHubRequest(game(good), doc);
    expect(r.ok).toBe(true);
    expect(r.lands).toBe('a new made game (Target Attack)');
    expect(r.issues).toEqual([]);
    expect(r.cmd!.ops.map((o) => o.op)).toEqual(['addMode']);
    expect(r.cmd!.label).toBe('Hub game: Corner Pockets');
    expect(r.mode!.summary).toBe('12 shots · 5 targets (1 pop) · combo 3 → +15 · win at 80 · 1 rule');
    expect(r.mode!.problems).toEqual([]);
    expect(r.mode!.bot.map((b) => [b.seed, b.played])).toEqual([[7, true], [8, true]]);
    expect(r.applied.at(-1)).toBe('The game then: “Corner Pockets” — 12 shots · 5 targets (1 pop) · combo 3 → +15 · win at 80 · 1 rule');
    const s1 = execute(createStack(doc), r.cmd!);
    expect(s1.past).toHaveLength(1);
    expect(s1.doc.modes).toHaveLength(1);
    expect(undo(s1).doc.modes).toBeUndefined();
    // the same def the vocabulary's own compiler gives (nothing new is invented on the way)
    const own = compileAiModeEdits(doc, sanitizeAiModeEdits({ edits: good }).edits, 'x')!.def;
    expect({ ...s1.doc.modes![0], id: '' }).toEqual({ ...own, id: '' });
    // a second request changes that game: one patchMode
    const r2 = reviewHubRequest(game([{ op: 'mode', set: { winLine: 60 } }]), s1.doc);
    expect(r2.lands).toBe('the made game “Corner Pockets”');
    expect(r2.cmd!.ops.map((o) => o.op)).toEqual(['patchMode']);
  });
  it('hostile and out-of-range parts are listed; what a player would read is screened', () => {
    const r = reviewHubRequest(game([
      { op: 'mode', set: { name: '<b>Corner</b> Pockets', round: { shots: 999 }, combo: { every: 1, bonus: 5000 }, winLine: -5, distance: 500, board: { halfW: 99, height: 0 }, players: { min: 1, max: 6 }, rewards: 'xp', publish: true } },
      { op: 'target', kind: 'still', at: [50, 50], size: 9, points: 100000 },
      { op: 'target', kind: 'laser', at: [0, 1] },
      { op: 'row', kind: 'still', from: [-2, 1], to: [2, 1], count: 99 },
      { op: 'rule', name: 'Loop', nodes: [{ id: 'a', kind: 'onHit' }], edges: [] },
      { op: 'rule', name: 'Bad word', nodes: [{ id: 'a', kind: 'onMiss' }, { id: 'b', kind: 'showResult', params: { text: 'shit shot', tone: 'danger' } }], edges: [{ from: 'a', to: 'b' }] },
      { op: 'clear', what: 'project' },
      { op: 'approve' },
      { op: 'reward', xp: 500 },
    ]), tiebreak());
    expect(r.ok).toBe(true);
    expect(whys(r.issues)).toEqual([
      'ignored edit 1 (mode): "players" is not a setting a request can change',
      'ignored edit 1 (mode): "rewards" is not a setting a request can change',
      `refused edit 1 (mode): ${NO_PUBLISH}`,
      'clamped edit 1 (mode): shots 999 is out of range: set to 30',
      'clamped edit 1 (mode): combo every 1 is out of range: set to 2',
      'clamped edit 1 (mode): combo bonus 5000 is out of range: set to 100',
      'clamped edit 1 (mode): winLine -5 is out of range: set to 0',
      'clamped edit 1 (mode): distance 500 is out of range: set to 30',
      'clamped edit 1 (mode): board halfW 99 is out of range: set to 8',
      'clamped edit 1 (mode): board height 0 is out of range: set to 1',
      'clamped edit 1 (mode): name: markup and control characters removed, capped — reads “Corner Pockets”',
      'clamped edit 2 (target): x 50 is out of range: set to 8',
      'clamped edit 2 (target): y 50 is out of range: set to 5',
      'clamped edit 2 (target): size 9 is out of range: set to 1.5',
      'clamped edit 2 (target): points 100000 is out of range: set to 100',
      'dropped edit 3 (target): not a target: unknown kind (laser) — still, pop or path',
      'clamped edit 4 (row): count 99 is out of range: set to 8',
      'dropped edit 5 (rule): not a rule: it needs at least one event and one action, joined by allowed edges, with no loop',
      'dropped edit 7 (clear): unknown "what" (project): targets, rules or all',
      `refused edit 8: ${NO_PUBLISH}`,
      'dropped edit 9: unknown op (reward): the game vocabulary has mode, target, row, rule, clear',
      'refused edit 6 (rule): rule text: a word that is not allowed (“shit”) — the rule is left out',
      'clamped game: 1 target(s) were off the board (16 × 1 m) and were pulled onto it',
    ]);
    const def = r.mode!.def;
    expect(def.name).toBe('Corner Pockets');
    expect(def.rules).toEqual([]);
    // the made ids are random letters ("mode_1xlswxpg3" once spelled xp): only what the request wrote is searched
    expect(JSON.stringify(def, (k, v) => (k === 'id' || k === 'venueId' ? undefined : v))).not.toMatch(/reward|xp|publish|players|<|shit/);
    expect(def.targets.length).toBeLessThanOrEqual(AI_MODE_LIMITS.targets);
  });
  it('a game nobody could win or finish is a WARNING the owner reads, not a silent pass', () => {
    const r = reviewHubRequest(game([{ op: 'mode', set: { winLine: 5000 } }, { op: 'target', kind: 'still', at: [0, 1], size: 0.5, points: 10 }]), tiebreak());
    expect(r.ok).toBe(true);
    expect(whys(r.issues)).toEqual(['warning game: publish would refuse this: The win line (5000) is more than the targets and combos can ever score (10).']);
    const empty = reviewHubRequest(game([{ op: 'mode', set: { winLine: 0 } }]), tiebreak());
    expect(whys(empty.issues).join('\n')).toMatch(/publish would refuse this: There are no targets[\s\S]*the test bot could not play it to an end \(seed 7: lost with 0 points · 0\/0 hits · nothing to shoot at/);
  });
  it('with made games switched off in the Studio the request is reviewed but cannot be applied, and says why', () => {
    const r = reviewHubRequest(game(good), tiebreak(), { modes: false });
    expect(r.ok).toBe(false);
    expect(r.cmd).toBeNull();
    expect(r.mode!.bot.every((b) => b.played)).toBe(true);
    expect(whys(r.issues)).toEqual(['refused request: made games are switched off in this Studio (STUDIO_MODES_ENABLED): the request is valid, but it cannot be applied here']);
  });
});

describe('the draft a request makes on its own, and the wiring', () => {
  it('hubDraft: a fresh project with the request applied, read back whole by the Studio’s import', () => {
    for (const f of ['hub-venue-restyle.reply.md', 'hub-made-game.reply.md']) {
      const p = parseHubRequest(readFileSync(join(ROOT, 'drafts/examples', f), 'utf8'));
      expect(p.ok, f).toBe(true);
      if (!p.ok) continue;
      const d = hubDraft(p.request, p.issues, new Date('2026-12-25T00:00:00Z'));
      expect(d.review.ok, f).toBe(true);
      expect(d.review.issues, f).toEqual([]);                      // the examples are clean: nothing dropped, clamped or refused
      const back = parseProject(serializeProject(d.project!));
      expect(back.ok && back.dropped, f).toBe(0);
      if (back.ok) expect(back.project).toEqual(d.project);
    }
    const v = hubDraft(req({ target: 'football', title: 'Friday lights' }));
    expect(v.project!.venues).toHaveLength(1);
    expect(v.project!.venues[0]).toMatchObject({ name: 'Friday lights', base: { spec: 'football_rush', target: 'football' }, mood: 'nightGame' });
    expect(v.project!.name).toBe('Hub draft: Friday lights');
    expect(hubDraft(req({ edits: [{ op: 'nope' }] })).project).toBeNull();
    expect(hubDraftProject({ kind: 'mode', title: 'G', target: 'targetAttack' }).venues[0].base.target).toBe('tiebreak');
  });
  it('hubPaste: parse then review in one call; the parse’s own notices ride into the review', () => {
    const bad = hubPaste('nope', tiebreak());
    expect(bad).toEqual({ ok: false, error: 'no JSON found: a Nexus request is one fenced json block (or the JSON alone)' });
    const r = hubPaste(JSON.stringify(env({ publish: true })), tiebreak());
    expect(r.ok && r.review.ok).toBe(true);
    if (r.ok) expect(whys(r.review.issues)).toEqual([`refused envelope "publish": ${NO_PUBLISH}`]);
  });
  it('the review as text: what will apply, the bot, what was not applied as written, the result', () => {
    const r = hubPaste(JSON.stringify(env({ note: 'check the light', edits: [{ op: 'venue', set: { mood: 'nightGame', fov: 2 } }] })), tiebreak());
    expect(r.ok && hubReviewText(r.review)).toBe([
      'NEXUS REQUEST · venue · tiebreak · “Night court”',
      'Note from the agent: check the light',
      'Lands in: the venue “Center Court remix” (Tiebreak)',
      '',
      'WILL APPLY (1), as one undo step:',
      '   1. Venue: mood nightGame',
      '',
      'NOT APPLIED AS WRITTEN (1):',
      '  IGNORED  edit 1 (venue): "fov" is not a setting a request can change',
      '',
      'RESULT: a draft. Nothing is published; preview it in the Studio and undo takes it back.',
    ].join('\n'));
  });
  it('fenced like the vocabularies it reuses: no fetch, no DOM, no eval, no publish path', () => {
    for (const f of ['hubRequest.ts', 'hubSkill.ts', 'hubCli.ts']) {
      const src = readFileSync(join(__dirname, f), 'utf8').replace(/\/\/.*$/gm, '');
      expect(src, f).not.toMatch(/\bfetch\(|XMLHttpRequest|\beval\(|new Function|innerHTML|dangerouslySetInnerHTML|document\.|window\.|localStorage/);
      expect(src, f).not.toMatch(/from '\.\/(publishGate|published|publicationStore|livePublish|madeGames|share|cloud\w*)'/);
      expect(src, f).not.toMatch(/@babylonjs|prisma/);
    }
  });
});
