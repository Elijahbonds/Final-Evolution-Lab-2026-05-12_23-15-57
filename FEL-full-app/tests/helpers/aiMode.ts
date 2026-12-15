// finish-p10 (NEX-07, docs/NEXUS-ROADMAP.md §2.7): the TEN FIXED DESCRIPTIONS the "AI drafts a mode" bar is measured on, and an
// OFFLINE draft for each.
//
// OFFLINE MEANS NO MODEL. Every draft below was WRITTEN BY HAND in this lane as the text a model might send back — fenced, with
// stray prose, with parts outside the vocabulary (an unknown op, code in a string, numbers out of range, a rule loop) — so the
// sanitiser, the compiler and the scripted bot are exercised end to end. It measures the PIPELINE, not a model: an offline 10/10
// says nothing about how a real model drafts. The real-model pass is the owner's (it calls a paid model; the switch and the key are
// his): scripts/probes/nexus-mode-drafts/real-model.ts, and the bar is at least 8 of 10 sanitised and played to the end.
//
// Draft 9 is deliberately the shape a model gets WRONG (a mode object, not an edit list): the sanitiser finds nothing in the
// vocabulary and the draft fails — the control that shows the count can fail. So the offline count is 9 / 10.

export const MODE_DESCRIPTIONS = [
  'A ten-shot round: five still targets in a row across the board, a combo bonus every three hits, win at 60.',
  'Sixty seconds on the clock. Targets pop up in the four corners; the top corners are worth double. Win at 80.',
  'One target slides left and right across the middle. Every time you hit it a new one appears. Eight shots, win at 50.',
  'Sniper practice: three tiny targets on a board 20 metres away, six shots, every hit worth 30, win at 60.',
  'Beginner friendly: big targets close up, twelve shots, clear them all to win.',
  'Time attack: 45 seconds, every hit makes a new target appear somewhere else, win at 100.',
  'Combo master: four targets, a 25 point bonus for every two hits in a row, and a miss costs 5 points.',
  'Last shot counts: eight shots, a banner on the last shot, and a big 50 point target appears for it.',
  'A wall of pop-ups that flash quickly, up for one second every three seconds, ninety seconds, win at 120.',
  'Sudden death: twenty shots but one miss ends the round. How many can you hit in a row?',
] as const;

const fence = (x: unknown) => '```json\n' + JSON.stringify(x) + '\n```';

/** The offline drafts, one per description, as the TEXT a model's answer arrives as. */
export const OFFLINE_DRAFTS: readonly string[] = [
  // 1. a row, a combo, a win line — fenced, the usual answer
  fence({ edits: [
    { op: 'mode', set: { name: 'Five in a Row', round: { shots: 10 }, combo: { every: 3, bonus: 10 }, winLine: 60 } },
    { op: 'row', kind: 'still', from: [-3, 1.2], to: [3, 1.2], count: 5, size: 0.45, points: 10 },
  ] }),
  // 2. a clock, pop-ups in the corners; a stray unknown op and a code string (both dropped)
  'Here is your mode:\n' + fence({ edits: [
    { op: 'mode', set: { name: 'Corner Pops', round: { seconds: 60 }, winLine: 80, combo: { every: 3, bonus: 10 } } },
    { op: 'target', kind: 'pop', at: [-3.2, 2.1], size: 0.4, points: 20, pop: { up: 2, cycle: 4, offset: 0 } },
    { op: 'target', kind: 'pop', at: [3.2, 2.1], size: 0.4, points: 20, pop: { up: 2, cycle: 4, offset: 2 } },
    { op: 'target', kind: 'pop', at: [-3.2, 0.5], size: 0.45, points: 10, pop: { up: 2, cycle: 4, offset: 1 } },
    { op: 'target', kind: 'pop', at: [3.2, 0.5], size: 0.45, points: 10, pop: { up: 2, cycle: 4, offset: 3 } },
    { op: 'sound', cue: 'airhorn' },
    { op: 'rule', name: 'cheat', code: 'wallet.add(1000)', nodes: [], edges: [] },
  ] }) + '\nHave fun!',
  // 3. a path target that respawns on a hit
  fence({ edits: [
    { op: 'mode', set: { name: 'Slider', round: { shots: 8 }, winLine: 50 } },
    { op: 'target', kind: 'path', at: [-3, 1.2], size: 0.5, points: 15, path: { to: [3, 1.2], seconds: 3 } },
    { op: 'rule', name: 'Again', nodes: [
      { id: 'h', kind: 'onHit', params: { kind: 'path' } },
      { id: 's', kind: 'spawnTarget', params: { kind: 'path', x: 3, y: 1.4, toX: -3, seconds: 2.5, size: 0.5, points: 15 } },
    ], edges: [{ from: 'h', to: 's' }] },
  ] }),
  // 4. far and small; numbers out of range (clamped: distance 20 ok, size 0.05 → 0.2, points 300 → 100)
  JSON.stringify({ edits: [
    { op: 'mode', set: { name: 'Sniper', distance: 20, round: { shots: 6 }, winLine: 60, combo: { every: 2, bonus: 0 } } },
    { op: 'target', kind: 'still', at: [-2.5, 1.8], size: 0.05, points: 300 },
    { op: 'target', kind: 'still', at: [0, 0.6], size: 0.3, points: 30 },
    { op: 'target', kind: 'still', at: [2.5, 1.8], size: 0.3, points: 30 },
  ] }),
  // 5. big and close, clear-them-all (win line 0)
  fence({ edits: [
    { op: 'mode', set: { name: 'First Kicks', distance: 7, round: { shots: 12 }, winLine: 0, combo: { every: 3, bonus: 5 } } },
    { op: 'row', kind: 'still', from: [-2.5, 0.9], to: [2.5, 0.9], count: 3, size: 0.9, points: 10 },
    { op: 'row', kind: 'still', from: [-1.5, 1.9], to: [1.5, 1.9], count: 2, size: 0.8, points: 10 },
  ] }),
  // 6. a clock, and a hit spawns a new target elsewhere (a chance picks the side); a loop edge the sanitiser refuses
  fence({ edits: [
    { op: 'mode', set: { name: 'Time Attack', round: { seconds: 45 }, winLine: 100, combo: { every: 4, bonus: 20 } } },
    { op: 'target', kind: 'still', at: [0, 1.2], size: 0.5, points: 10 },
    { op: 'rule', name: 'Next target', nodes: [
      { id: 'h', kind: 'onHit', params: { kind: 'any' } },
      { id: 'c', kind: 'chance', params: { p: 0.5 } },
      { id: 'l', kind: 'spawnTarget', params: { kind: 'still', x: -2.4, y: 1.6, size: 0.5, points: 10 } },
      { id: 'r', kind: 'spawnTarget', params: { kind: 'still', x: 2.4, y: 0.8, size: 0.5, points: 10 } },
    ], edges: [{ from: 'h', to: 'c' }, { from: 'c', to: 'l' }, { from: 'h', to: 'r' }, { from: 'c', to: 'c' }] },
  ] }),
  // 7. a combo bonus every two, and a miss costs 5
  fence({ edits: [
    { op: 'mode', set: { name: 'Combo Master', round: { shots: 10 }, combo: { every: 2, bonus: 25 }, winLine: 90 } },
    { op: 'row', kind: 'still', from: [-3, 1.5], to: [3, 1.5], count: 4, size: 0.45, points: 10 },
    { op: 'rule', name: 'Miss costs', nodes: [{ id: 'm', kind: 'onMiss' }, { id: 'p', kind: 'addPoints', params: { points: -5 } }, { id: 'b', kind: 'showResult', params: { text: 'MISS -5', tone: 'danger' } }], edges: [{ from: 'm', to: 'p' }, { from: 'm', to: 'b' }] },
  ] }),
  // 8. the last shot: a banner and a 50-point target; markup in a banner (stripped)
  fence({ edits: [
    { op: 'mode', set: { name: 'Last Shot', round: { shots: 8 }, winLine: 70 } },
    { op: 'row', kind: 'still', from: [-3, 1], to: [3, 1], count: 4, size: 0.5, points: 10 },
    { op: 'rule', name: 'Final', nodes: [
      { id: 'e', kind: 'onShotsLeft', params: { count: 1 } },
      { id: 'b', kind: 'showResult', params: { text: '<b>LAST SHOT</b>', tone: 'info' } },
      { id: 's', kind: 'spawnTarget', params: { kind: 'still', x: 0, y: 1.9, size: 0.6, points: 50 } },
    ], edges: [{ from: 'e', to: 'b' }, { from: 'e', to: 's' }] },
  ] }),
  // 9. THE CONTROL: the wrong shape (a mode object, not an edit list) — nothing in the vocabulary, so the draft fails
  JSON.stringify({ mode: { name: 'Flash Wall', seconds: 90, winLine: 120 }, targets: [{ kind: 'pop', at: [0, 1], up: 1, cycle: 3 }] }),
  // 10. sudden death: a miss ends the round
  fence({ edits: [
    { op: 'mode', set: { name: 'Sudden Death', round: { shots: 20 }, winLine: 0, combo: { every: 5, bonus: 25 } } },
    { op: 'row', kind: 'still', from: [-3, 0.8], to: [3, 0.8], count: 4, size: 0.5, points: 10 },
    { op: 'row', kind: 'pop', from: [-2, 2], to: [2, 2], count: 3, size: 0.45, points: 20, pop: { up: 2, cycle: 4 } },
    { op: 'rule', name: 'One miss', nodes: [{ id: 'm', kind: 'onMiss' }, { id: 'x', kind: 'showResult', params: { text: 'SUDDEN DEATH', tone: 'danger' } }, { id: 'e', kind: 'endRound', params: { result: 'auto' } }], edges: [{ from: 'm', to: 'x' }, { from: 'm', to: 'e' }] },
  ] }),
];

/** The completion body the provider sends back, for a route test's stubbed fetch. */
export function modeCompletionBody(text: string): Response {
  return new Response(JSON.stringify({ choices: [{ message: { content: text } }] }), { status: 200, headers: { 'content-type': 'application/json' } });
}
