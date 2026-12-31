// QUALITY PASS 25 (audit Phase 15, third pass): the Coast's three activities. A scripted player, walking only over ground the
// zone lets a person stand on, can finish each one; walking away is quiet; and with `coast.events` 0 nothing is mounted, no
// storage is touched and the page draws nothing.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { ZONE_MAX_X, ZONE_MAX_Z, ZONE_MIN_X, ZONE_MIN_Z, arrivalSpawn, walkable } from './zoneLayout';
import { buildingTopAt } from './zoneTown';
import { COAST_EVENT_SPOTS, COAST_PARTS, placeById, spotProblem, type CoastPart, type Pt } from './coastGround';
import {
  COAST_EVENTS, COAST_EVENTS_KEY, COAST_EVENTS_PER_DAY, COAST_EVENT_DEFS, COAST_EVENT_LEAVE_M, COAST_EVENT_NOTICE_M, CoastEvents, allCoastEventLines, coastEventOrder,
  coastEventsOn, coastEventsUi, coastOfferFor, coastPromptFor, emptyCoastEvents, openCoastEventsDevice, parseCoastEvents, serializeCoastEvents,
  type CoastEventDef, type CoastEventsNote, type CoastEventsStore,
} from './coastEvents';
import { closeCoastEvents, coastEventsFrame, coastEventsMounted, mountCoastEvents } from './coastEventsView';
import { CoastEventPrompt, CoastEventPromptView } from '@/app/play/coast/eventPrompt';

const on = () => { resetFeelForTests(); setFeelUser(true); setFeelSession(null); setFeelOverride('coast.events', 1); };
afterEach(() => { resetFeelForTests(); coastEventsUi.set(null); });

class SpyStore implements CoastEventsStore {
  reads = 0; writes = 0; data = new Map<string, string>();
  getItem(k: string) { this.reads++; return this.data.get(k) ?? null; }
  setItem(k: string, v: string) { this.writes++; this.data.set(k, v); }
}

// ── the scripted player: a walk over the zone's own ground plan (2 m cells, houses out), at a walking pace ─────────────────
const CELL = 2, COLS = Math.ceil((ZONE_MAX_X - ZONE_MIN_X) / CELL), ROWS = Math.ceil((ZONE_MAX_Z - ZONE_MIN_Z) / CELL);
const cellOf = (x: number, z: number) => Math.floor((z - ZONE_MIN_Z) / CELL) * COLS + Math.floor((x - ZONE_MIN_X) / CELL);
const centre = (k: number): Pt => [ZONE_MIN_X + ((k % COLS) + 0.5) * CELL, ZONE_MIN_Z + (Math.floor(k / COLS) + 0.5) * CELL];
const openCell = (k: number) => { const [x, z] = centre(k); return walkable(x, z) && buildingTopAt(x, z) === null; };
/** The cells a walker crosses from a to b (breadth first: a shortest walk on the ground plan), then b itself. */
function walkPath(a: Pt, b: Pt): Pt[] {
  const from = cellOf(a[0], a[1]), to = cellOf(b[0], b[1]);
  const prev = new Int32Array(COLS * ROWS).fill(-1);
  const queue = [from]; prev[from] = from;
  for (let q = 0; q < queue.length && prev[to] < 0; q++) {
    const k = queue[q], i = k % COLS;
    for (const n of [i > 0 ? k - 1 : -1, i < COLS - 1 ? k + 1 : -1, k - COLS, k + COLS]) if (n >= 0 && n < prev.length && prev[n] < 0 && openCell(n)) { prev[n] = k; queue.push(n); }
  }
  if (prev[to] < 0) throw new Error(`no walk from ${a} to ${b}`);
  const out: Pt[] = [b];
  for (let k = to; k !== from; k = prev[k]) out.push(centre(k));
  return out.reverse();
}
const WALK_MPS = 4, DT = 0.1;

interface Run { notes: CoastEventsNote[]; walkedM: number; sec: number; offGround: number }
/** Walk to the marker, stop, then do each step the prompt asks for. Every position fed to the machine is checked standable. */
function playThrough(m: CoastEvents, def: CoastEventDef, part: CoastPart, day: number, start: Pt): Run {
  const run: Run = { notes: [], walkedM: 0, sec: 0, offGround: 0 };
  let at: Pt = start;
  const tick = (grounded = true) => {
    if (!walkable(at[0], at[1]) || buildingTopAt(at[0], at[1]) !== null) run.offGround++;
    run.notes.push(...m.step({ day, part, dt: DT, x: at[0], z: at[1], grounded })); run.sec += DT;
  };
  const walkTo = (to: Pt) => {
    for (const p of walkPath(at, to)) {
      let d = Math.hypot(p[0] - at[0], p[1] - at[1]);
      while (d > 1e-6) { const s = Math.min(d, WALK_MPS * DT); at = [at[0] + ((p[0] - at[0]) * s) / d, at[1] + ((p[1] - at[1]) * s) / d]; run.walkedM += s; d -= s; tick(); }
    }
  };
  walkTo(def.start);
  for (let i = 0; i < 12 && m.view({ day, part }).phase !== 'active'; i++) tick();
  for (let guard = 0; guard < 20; guard++) {
    const v = m.view({ day, part });
    if (v.phase !== 'active' || !v.target || v.def?.id !== def.id) break;
    const st = def.steps[v.step];
    walkTo(st.at);
    if (st.verb === 'jump') { for (let i = 0; i < 4; i++) tick(false); tick(); }
    else if (st.verb === 'stay') for (let i = 0; i < Math.ceil((st.seconds ?? 1) / DT) + 2 && m.view({ day, part }).step === v.step && m.view({ day, part }).phase === 'active'; i++) tick();
    else tick();
  }
  return run;
}
/** A day on which `id` is the first activity offered at `part`. */
const dayFor = (id: string, part: CoastPart): number => { for (let d = 20000; d < 20400; d++) if (coastOfferFor(emptyCoastEvents(d), { day: d, part })?.id === id) return d; throw new Error(`no day offers ${id}`); };
const landing = (): Pt => { const s = arrivalSpawn().pos; return [s.x, s.z]; };

describe('coast.events: the switch', () => {
  it('ships ON (the owner\'s pick, 2026-12-30)', () => { expect(COAST_EVENTS).toBe(1); expect(coastEventsOn()).toBe(true); });
  it('off: the mode mounts nothing, builds no mesh, reads no storage, and the page draws nothing', () => {
    setFeelUser(true); setFeelSession(null); setFeelOverride('coast.events', 0);
    const engine = new NullEngine(), scene = new Scene(engine);
    const store = new SpyStore();
    const g = globalThis as { window?: unknown };
    const had = 'window' in g, was = g.window;
    g.window = { localStorage: store, location: { search: '' } };
    try {
      const meshes = scene.meshes.length;
      mountCoastEvents(scene, () => ({ pos: { x: 74, z: -52 }, grounded: true }));
      for (let i = 0; i < 30; i++) coastEventsFrame(scene, 0.1);
      closeCoastEvents(scene, true);
      expect(coastEventsMounted()).toBe(0);
      expect(scene.meshes.length).toBe(meshes);
      expect([store.reads, store.writes]).toEqual([0, 0]);
      expect(coastEventsUi.getSnapshot()).toBeNull();
      expect(renderToStaticMarkup(<CoastEventPrompt on />)).toBe('');
    } finally { if (had) g.window = was; else delete g.window; scene.dispose(); engine.dispose(); }
  });
  it('on: one marker mesh at most, the prompt written, the device copy written only on a change, all gone on close', () => {
    on();
    const engine = new NullEngine(), scene = new Scene(engine);
    const store = new SpyStore();
    const g = globalThis as { window?: unknown };
    const had = 'window' in g, was = g.window;
    g.window = { localStorage: store, location: { search: '?daypart=midday' } };
    try {
      const def = COAST_EVENT_DEFS.find((d) => d.parts.includes('midday'))!;
      const me = { pos: { x: 0, z: 0 }, grounded: true };
      const meshes = scene.meshes.length;
      mountCoastEvents(scene, () => me);
      mountCoastEvents(scene, () => me);
      expect(coastEventsMounted()).toBe(1);
      expect(store.reads).toBe(1);
      // stand on whichever marker today offers
      coastEventsFrame(scene, 0.1);
      const offered = COAST_EVENT_DEFS.filter((d) => d.parts.includes('midday'));
      let found: CoastEventDef | null = null;
      for (const d of offered) {
        me.pos = { x: d.start[0], z: d.start[1] };
        for (let i = 0; i < 12; i++) coastEventsFrame(scene, 0.1);
        if (coastEventsUi.getSnapshot()?.phase === 'active') { found = d; break; }
      }
      expect(found ?? def).toBeTruthy();
      expect(coastEventsUi.getSnapshot()?.phase).toBe('active');
      expect(scene.meshes.length).toBe(meshes + 1);
      expect(scene.getMeshByName('coast_event_marker')?.material?.name).toBe('coast_event_marker_mat');
      expect(store.writes).toBe(1);
      for (let i = 0; i < 20; i++) coastEventsFrame(scene, 0.1);
      expect(store.writes).toBe(1);                               // standing still writes nothing more
      expect(scene.meshes.length).toBe(meshes + 1);
      expect(parseCoastEvents(store.data.get(COAST_EVENTS_KEY)).active?.id).toBe(found!.id);
      closeCoastEvents(scene, true);
      expect(coastEventsMounted()).toBe(0);
      expect(scene.meshes.length).toBe(meshes);
      expect(coastEventsUi.getSnapshot()).toBeNull();
    } finally { if (had) g.window = was; else delete g.window; scene.dispose(); engine.dispose(); }
  });
  it('CoastZoneMode and the page reach it in one line each, and only through the switch', () => {
    const mode = readFileSync(resolve(__dirname, '../../babylon/modes/CoastZoneMode.ts'), 'utf8');
    expect(mode.match(/mountCoastEvents\(/g)).toHaveLength(1);
    expect(mode.match(/coastEventsFrame\(/g)).toHaveLength(1);
    expect(mode.match(/closeCoastEvents\(/g)).toHaveLength(1);
    const view = readFileSync(resolve(__dirname, 'coastEventsView.ts'), 'utf8');
    expect(view).toMatch(/if \(!coastEventsOn\(\) \|\| mounts\.has\(scene\)\) return;/);
    const stage = readFileSync(resolve(__dirname, '../../../app/play/coast/stage.tsx'), 'utf8');
    expect(stage.match(/<CoastEventPrompt /g)).toHaveLength(1);
  });
});

describe('the three activities, as data', () => {
  it('there are three, each on a coastGround event spot at a known place, built from go, stay and jump only', () => {
    expect(COAST_EVENT_DEFS.map((d) => d.id)).toEqual(['beach-tidy', 'lantern-wade', 'lookout-walk']);
    for (const d of COAST_EVENT_DEFS) {
      const anchor = COAST_EVENT_SPOTS.find((a) => a.id === d.anchor);
      expect(anchor?.at, d.id).toEqual(d.start);
      expect(placeById(d.place), d.id).toBeTruthy();
      for (const p of d.parts) { expect(COAST_PARTS).toContain(p); expect(anchor!.parts).toContain(p); }
      expect(d.steps.length).toBeGreaterThanOrEqual(3);
      for (const s of d.steps) { expect(['go', 'stay', 'jump']).toContain(s.verb); if (s.verb === 'stay') expect(s.seconds).toBeGreaterThan(0); }
    }
    expect(COAST_EVENT_DEFS.flatMap((d) => d.steps.map((s) => s.verb))).toEqual(expect.arrayContaining(['go', 'stay', 'jump']));
  });
  it('every marker and every step is on standable ground a person can walk to, off every door ring, and within reach of the last', () => {
    for (const d of COAST_EVENT_DEFS) {
      expect(spotProblem(d.start[0], d.start[1]), d.id).toBe('');
      let prev: Pt = d.start;
      for (const s of d.steps) {
        expect(spotProblem(s.at[0], s.at[1]), `${d.id}: ${s.prompt}`).toBe('');
        expect(Math.hypot(s.at[0] - prev[0], s.at[1] - prev[1]), `${d.id}: ${s.prompt}`).toBeLessThan(COAST_EVENT_LEAVE_M / 2);
        prev = s.at;
      }
    }
  });
  it('some activity fits every part of the day, and the order is the same for everyone on a day', () => {
    for (const p of COAST_PARTS) expect(COAST_EVENT_DEFS.some((d) => d.parts.includes(p)), p).toBe(true);
    expect(coastEventOrder(20001)).toEqual(coastEventOrder(20001));
    expect(new Set([...Array(40)].map((_, i) => coastEventOrder(20000 + i)[0])).size).toBe(3);
  });
  it('the words are plain and kind: no digits to read, no shouting, nothing about harm, winning, money or other people online', () => {
    for (const line of allCoastEventLines().filter((l) => !/^Step \d/.test(l))) {
      expect(line, line).not.toMatch(/\d/);
      expect(line, line).not.toMatch(/\b(kill|dead|die|fight|beat|hurt|destroy|fail|lose|lost|hurry|quick|coins?|credits?|XP|points|buy|chat|friends?|message|health|heal|calories?)\b/i);
      expect(line, line).not.toMatch(/[A-Z]{3,}|!/);
      expect(line.length, line).toBeLessThanOrEqual(110);
    }
  });
});

describe('a scripted player finishes each one, on the real ground', () => {
  for (const def of COAST_EVENT_DEFS) {
    it(`${def.id}: from the Landing to the marker, through every step, to the thank-you`, () => {
      const part = def.parts[def.parts.length - 1], day = dayFor(def.id, part);
      const m = new CoastEvents(emptyCoastEvents(day));
      expect(m.view({ day, part }).def?.id).toBe(def.id);
      const run = playThrough(m, def, part, day, landing());
      expect(run.offGround).toBe(0);
      expect(run.notes.map((n) => n.type)).toEqual(['started', ...def.steps.slice(1).map(() => 'step'), 'resolved']);
      expect(m.state()).toMatchObject({ day, done: [def.id], passed: [], active: null, helped: { [def.id]: 1 } });
      const v = m.view({ day, part });
      expect(v.phase).toBe('done'); expect(v.text).toBe(def.done);
      expect(run.sec).toBeLessThan(600);   // assumption: under ten minutes at a walk, the Landing included
    });
  }
  it('a jump step needs a real jump: standing at the lookout does not pass it', () => {
    const def = COAST_EVENT_DEFS.find((d) => d.id === 'lookout-walk')!, day = dayFor(def.id, 'midday');
    const m = new CoastEvents({ ...emptyCoastEvents(day), active: { id: def.id, step: 2 } });
    const [x, z] = def.steps[2].at;
    for (let i = 0; i < 50; i++) expect(m.step({ day, part: 'midday', dt: 0.1, x, z, grounded: true })).toEqual([]);
    expect(m.step({ day, part: 'midday', dt: 0.1, x, z, grounded: false })).toEqual([]);
    expect(m.step({ day, part: 'midday', dt: 0.1, x, z, grounded: false })).toEqual([{ type: 'step', id: def.id, step: 3 }]);
  });
});

describe('gentle: nothing is lost, timed or scolded', () => {
  const def = COAST_EVENT_DEFS[0], part: CoastPart = 'morning';
  it('walking past an offer changes nothing and writes nothing', () => {
    const day = dayFor(def.id, part), m = new CoastEvents(emptyCoastEvents(day));
    for (const pace of [0.4, 0.15]) for (let x = def.start[0] - 20; x < def.start[0] + 20; x += pace) m.step({ day, part, dt: 0.1, x, z: def.start[1], grounded: true });   // a run, then a slow walk
    expect(m.state()).toEqual(emptyCoastEvents(day));
    expect(m.takeDirty()).toBe(false);
  });
  it('waiting inside a started one never ends it; walking far away ends it quietly and it is not offered again that day', () => {
    const day = dayFor(def.id, part), m = new CoastEvents({ ...emptyCoastEvents(day), active: { id: def.id, step: 0 } });
    for (let i = 0; i < 3000; i++) m.step({ day, part, dt: 1, x: def.start[0], z: def.start[1], grounded: true });
    expect(m.state().active).toEqual({ id: def.id, step: 0 });
    const far = def.steps[0].at[0] + COAST_EVENT_LEAVE_M + 5;
    expect(m.step({ day, part, dt: 0.1, x: far, z: def.steps[0].at[1], grounded: true })).toEqual([{ type: 'left', id: def.id }]);
    expect(m.view({ day, part }).text).toBe(def.quiet);
    expect(m.state().passed).toEqual([def.id]);
    expect(coastOfferFor(m.state(), { day, part })?.id).not.toBe(def.id);
    expect(coastOfferFor(emptyCoastEvents(day + 1), { day: day + 1, part })).toBeTruthy();
  });
  it('no more than the daily number, and a new day starts clean but keeps the count', () => {
    const day = 20010;
    const full = { ...emptyCoastEvents(day), done: COAST_EVENT_DEFS.slice(0, COAST_EVENTS_PER_DAY).map((d) => d.id), helped: { [def.id]: 4 } };
    for (const p of COAST_PARTS) expect(coastOfferFor(full, { day, part: p })).toBeNull();
    const m = new CoastEvents(full);
    m.step({ day: day + 1, part, dt: 0.1, x: 0, z: 0, grounded: true });
    expect(m.state()).toMatchObject({ day: day + 1, done: [], passed: [] });
    expect(m.helped(def.id)).toBe(4);
    const offer = m.view({ day: day + 1, part });
    if (offer.def?.id === def.id) expect(offer.text).toBe(def.offerAgain);
  });
  it('bad input is ignored', () => {
    const m = new CoastEvents(emptyCoastEvents(5));
    expect(m.step({ day: 5, part: 'morning', dt: NaN, x: NaN, z: 0, grounded: true })).toEqual([]);
    expect(m.step({ day: 5.5, part: 'morning', dt: 0.1, x: 0, z: 0, grounded: true })).toEqual([]);
    expect(m.step({ day: 5, part: 'teatime' as CoastPart, dt: 0.1, x: def.start[0], z: def.start[1], grounded: true })).toEqual([]);
    expect(m.state()).toEqual(emptyCoastEvents(5));
  });
});

describe('storage: this device only, rebuilt field by field', () => {
  it('round trips, and anything unreadable is a fresh start', () => {
    const s = { day: 20000, done: ['beach-tidy'], passed: ['lookout-walk'], active: { id: 'lantern-wade', step: 2 }, helped: { 'beach-tidy': 3 } };
    expect(parseCoastEvents(serializeCoastEvents(s))).toEqual(s);
    for (const raw of [null, '', 'x', '[]', '{"v":2,"day":1}', '{"v":1,"day":-1}', 'a'.repeat(5000)]) expect(parseCoastEvents(raw)).toEqual(emptyCoastEvents());
    const odd = parseCoastEvents(JSON.stringify({ v: 1, day: 3, done: ['beach-tidy', 'nope', 7], passed: ['beach-tidy'], active: { id: 'lantern-wade', step: 99 }, helped: { 'beach-tidy': 1e9, 'lookout-walk': 2, x: 1 }, extra: { deep: true } }));
    expect(odd).toEqual({ day: 3, done: ['beach-tidy'], passed: [], active: null, helped: { 'lookout-walk': 2 } });
  });
  it('a device with no storage, or one that throws, still plays', () => {
    expect(openCoastEventsDevice(null).read()).toEqual(emptyCoastEvents());
    expect(openCoastEventsDevice(null).write(emptyCoastEvents())).toBe(false);
    const bad: CoastEventsStore = { getItem() { throw new Error('no'); }, setItem() { throw new Error('full'); } };
    expect(openCoastEventsDevice(bad).read()).toEqual(emptyCoastEvents());
    expect(openCoastEventsDevice(bad).write(emptyCoastEvents())).toBe(false);
  });
  it('the files hold no reward, no network and no other storage', () => {
    for (const f of ['coastEvents.ts', 'coastEventsView.ts', 'coastGround.ts']) {
      const src = readFileSync(resolve(__dirname, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      expect(src, f).not.toMatch(/fetch\(|XMLHttpRequest|WebSocket|sessionStorage|indexedDB|document\.cookie|lib\/reputation|lib\/economy|credits|prisma/i);
    }
  });
});

describe('the prompt', () => {
  const def = COAST_EVENT_DEFS[0];
  it('an offer shows only near its marker; the metres are rounded; at the marker it says close by', () => {
    const day = dayFor(def.id, 'morning'), v = new CoastEvents(emptyCoastEvents(day)).view({ day, part: 'morning' });
    expect(coastPromptFor(v, def.start[0] + COAST_EVENT_NOTICE_M + 1, def.start[1])).toBeNull();
    expect(coastPromptFor(v, def.start[0] + 22, def.start[1])).toMatchObject({ id: def.id, phase: 'offer', meters: 20, text: def.offer });
    expect(coastPromptFor(v, def.start[0], def.start[1])?.meters).toBeNull();
  });
  it('renders a status chip with no control in it', () => {
    const html = renderToStaticMarkup(<CoastEventPromptView prompt={{ id: def.id, phase: 'active', kind: def.kind, title: def.title, text: def.steps[3].prompt, step: 3, steps: 4, meters: 15, hold: 0.5 }} />);
    expect(html).toContain('role="status"'); expect(html).toContain('Step 4 of 4'); expect(html).toContain('15 m'); expect(html).toContain('width:50%');
    const page = readFileSync(resolve(__dirname, '../../../app/play/coast/eventPrompt.tsx'), 'utf8');
    expect(page).not.toMatch(/<button|<a\s|onClick|onPointer|href=|role="button"|localStorage|fetch\(/);
    coastEventsUi.set({ id: def.id, phase: 'offer', kind: def.kind, title: def.title, text: def.offer, step: 0, steps: 4, meters: null, hold: 0 });
    expect(renderToStaticMarkup(<CoastEventPromptView prompt={coastEventsUi.getSnapshot()!} />)).toContain('Someone needs a hand');
    expect(renderToStaticMarkup(<CoastEventPrompt on={false} />)).toBe('');
  });
});
