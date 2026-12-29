// The body rating in casual hoops (prq.casualOn; owner 2026-12-29: yes, "after it has been tried on a phone"). What it adds, whom it can never
// touch, the owner's one-visit try, and what the start card says.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const knobs = vi.hoisted(() => new Map<string, number>());
vi.mock('@/lib/feel-panel/feel', () => ({ feel: (id: string, d: number) => knobs.get(id) ?? d }));
vi.mock('../../lib/feel-panel/feel', () => ({ feel: (id: string, d: number) => knobs.get(id) ?? d }));
const user = vi.hoisted(() => ({ id: 'u1' as string | null, row: null as null | { role: string; email: string | null } }));
vi.mock('@/lib/camp/server', () => ({ currentUserId: async () => user.id }));
vi.mock('@/lib/db', () => ({ prisma: { user: { findUnique: async () => { if (!user.row) throw new Error('down'); return user.row; } } } }));
vi.mock('@/lib/prq-real/server', () => ({ loadPrqReal: async () => ({ who: 'adult', dobYear: 1995, results: [], movement: [] }) }));

import { GET } from '@/app/api/prq/real/route';
import { GET as TRY } from '@/app/api/prq/try/route';
import { BodyLine } from '@/components/prq-real/body-line';
import { COMPETITIVE_PARAMS } from '@/lib/babylon/core/playFrame';
import { formedRun } from '@/lib/babylon/hoops/evoCourt';
import { ARCHETYPE_IDS } from '@/lib/babylon/hoops/evolutions';
import { TODAY_RUN, loadRatedTuning } from '@/lib/babylon/hoops/ratedPlay';
import { NEUTRAL_RATINGS, TODAY_TUNING, tuningFor, type HoopsAthlete } from '@/lib/babylon/hoops/ratings';
import { bodyTry, nudgeAthlete, saidLine } from '@/lib/prq-real/casual';
import { mayTryBody } from '@/lib/prq-real/mayTry';
import { bodyKey, meKey } from '@/lib/prq-real/phone';
import { ownerKey } from '@/lib/profile-v2/athletePoster';

const YEAR = new Date().getFullYear(), day = () => new Date(Date.now() - 86_400_000).toISOString(), OWNER = ownerKey('u1');
const typed = (test: string, value: number, unit: string) => ({ id: test, test, value, unit, how: 'self', at: day() });
const LOW = [typed('longJump', 170, 'cm'), typed('sitUps', 8, 'reps'), typed('sideStep', 26, 'reps')];
const MIDDLE = [typed('longJump', 215, 'cm'), typed('sitUps', 23, 'reps'), typed('sideStep', 43, 'reps')];
const HIGH = [typed('longJump', 285, 'cm'), typed('sitUps', 44, 'reps'), typed('sideStep', 62, 'reps')];
let kept: Record<string, string> = {};
const view = { hoops: { ratings: { ...NEUTRAL_RATINGS }, position: 'wing', heightIn: 76 } };
const answer = ({ may: _m, ...over }: Record<string, unknown> = {}) => ({ who: 'adult', dobYear: YEAR - 29, camera: false, results: [], movement: [], unnamed: [], lifts: [], hoops: null, owner: OWNER, ...over });
const server = (over: { may?: boolean } & Record<string, unknown> | null = {}) => vi.fn(async (url: string) => ({ ok: over !== null || !url.startsWith('/api/prq/'), status: 200,
  json: async () => (url === '/api/prq/real' ? answer(over!) : url === '/api/prq/try' ? { may: over!.may } : view) }) as unknown as Response);
const phone = (results: object[]) => { kept = { [bodyKey(OWNER)]: JSON.stringify({ results, movement: [], settled: [] }), [meKey(OWNER)]: JSON.stringify({ group: 'men', bodyKg: null }) }; };
const run = async (results: object[], search = '', over: Parameters<typeof server>[0] = {}) => { phone(results); return loadRatedTuning({}, search, server(over) as never); };

beforeEach(() => {
  knobs.clear(); kept = {}; user.id = 'u1'; user.row = null;
  vi.stubGlobal('window', { localStorage: { getItem: (k: string) => kept[k] ?? null, setItem() {}, removeItem() {} }, location: { search: '' } });
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('what it adds at 1', () => {
  beforeEach(() => { knobs.set('prq.casualOn', 1); });
  it('a low, a middle and a high body, from tests typed on this device: only the high one moves, and only up', async () => {
    const low = await run(LOW), middle = await run(MIDDLE), high = await run(HIGH);
    expect(low.athlete!.ratings).toEqual(NEUTRAL_RATINGS);
    expect(low.tuning).toEqual({ ...TODAY_TUNING });
    for (const id of ['speed', 'finishing', 'defense'] as const) {
      expect(middle.athlete!.ratings[id], id).toBeLessThan(52);
      expect(high.athlete!.ratings[id], id).toBeGreaterThan(53);
      expect(high.athlete!.ratings[id], id).toBeLessThanOrEqual(60);
    }
    expect([high.athlete!.ratings.shooting, high.athlete!.ratings.handle]).toEqual([50, 50]);
  });
  it('nobody without tests, and nobody the reader does not know, plays anything but today', async () => {
    for (const over of [{}, null, { who: 'teen', dobYear: null }, { who: 'none', dobYear: null }]) {
      const r = await run([], '', over);
      expect(r.tuning, JSON.stringify(over)).toEqual({ ...TODAY_TUNING });
      expect(saidLine()).toBeNull();
    }
    expect((await run(HIGH, '', { who: 'teen', dobYear: null })).tuning, 'a teen with typed tests').toEqual({ ...TODAY_TUNING });
    expect((await run(HIGH, '', { owner: ownerKey('someone-else') })).tuning, 'another account on this device').toEqual({ ...TODAY_TUNING });
  });
  it('never down, for any builder, any body and any form', () => {
    const bodies = [60, 75, 76, 88, 99, null];
    for (const base of [40, 50, 71, 88, 90]) for (const jump of bodies) for (const agility of bodies) for (const strength of bodies) {
      const a: HoopsAthlete = { ratings: { speed: base, handle: base, shooting: base, finishing: base, defense: base }, position: 'big', heightIn: 74 };
      const b = nudgeAthlete(a, [{ id: 'jump', rating: jump }, { id: 'agility', rating: agility }, { id: 'speed', rating: null }, { id: 'strength', rating: strength }]);
      const was = tuningFor(a, { ratingFree: false }), is = tuningFor(b, { ratingFree: false });
      for (const k of ['speed', 'handle', 'shooting', 'finishing', 'defense'] as const) { expect(b.ratings[k]).toBeGreaterThanOrEqual(a.ratings[k]); expect(b.ratings[k]).toBeLessThanOrEqual(90); }
      expect(is.finishContestScale).toBeLessThanOrEqual(was.finishContestScale);
      for (const k of ['topSpeedScale', 'slideSpeedScale', 'stealReachScale', 'blockReachAddM'] as const) expect(is[k]).toBeGreaterThanOrEqual(was[k]);
    }
  });
  it('the higher of Speed and Agility counts, never both', () => {
    const a: HoopsAthlete = { ratings: { ...NEUTRAL_RATINGS }, position: 'wing', heightIn: 76 };
    expect(nudgeAthlete(a, [{ id: 'speed', rating: 99 }, { id: 'agility', rating: 99 }]).ratings.speed).toBe(60);
  });
  it('the most it can ever be, in plain numbers', () => {
    const top = tuningFor(nudgeAthlete({ ratings: { ...NEUTRAL_RATINGS }, position: 'wing', heightIn: 76 }, (['jump', 'speed', 'strength'] as const).map((id) => ({ id, rating: 99 }))), { ratingFree: false });
    expect([top.topSpeedScale, top.finishContestScale, top.slideSpeedScale, top.stealReachScale, top.blockReachAddM].map((x) => +x.toFixed(4))).toEqual([1.015, 0.9625, 1.015, 1.0125, 0.01]);
    expect([top.greenScale, top.handle, top.moveLeanScale, top.reachAddM]).toEqual([1, 50, 1, 0]);
  });
});

describe('games other people compare', () => {
  it('ranked, staked, arena, challenge, online and party: asked for nothing and the same bytes at 0, at 1 and with a try in the address', async () => {
    const today = JSON.stringify({ ...TODAY_RUN, why: 'ratingFree' });
    phone(HIGH);
    for (const on of [0, 1]) for (const k of COMPETITIVE_PARAMS) for (const extra of ['', '&playtest=1&mybody=99']) {
      knobs.set('prq.casualOn', on);
      const f = server({ may: true });
      expect(JSON.stringify(await loadRatedTuning({}, `?${k}=1${extra}`, f as never)), k).toBe(today);
      expect(f, k).not.toHaveBeenCalled();
      expect(saidLine()).toBeNull();
    }
    for (const stamp of [{ felCompetitive: true }, { felRanked: true }]) expect(JSON.stringify(await loadRatedTuning(stamp, '?playtest=1&mybody=99', server({ may: true }) as never))).toBe(today);
  });
  it('3-Point and the dunk games read no rating at all, so nothing about a body reaches them', () => {
    for (const f of ['ThreePointMode', 'DunkMode', 'DunkDuelMode']) expect(readFileSync(`lib/babylon/modes/${f}.ts`, 'utf8'), f).not.toMatch(/ratedPlay|prq-real\/(casual|client|mark)|hoops\/ratings'/);
  });
  it('a form laid over the run keeps the rule', async () => {
    knobs.set('prq.casualOn', 1);
    const plain = await run([]), high = await run(HIGH);
    for (const form of ARCHETYPE_IDS) {
      const a = formedRun(high, form, '').tuning, b = formedRun(plain, form, '').tuning;
      expect([a.topSpeedScale >= b.topSpeedScale, a.finishContestScale <= b.finishContestScale, a.slideSpeedScale >= b.slideSpeedScale], String(form)).toEqual([true, true, true]);
    }
  });
});

describe('one visit’s try', () => {
  it('needs a playtest run and the word in the address', () => {
    expect([bodyTry(''), bodyTry('?mybody=99'), bodyTry('?playtest=1'), bodyTry('?playtest=1&mybody=')]).toEqual([null, null, null, null]);
    expect([bodyTry('?playtest=1&mybody=me'), bodyTry('?playtest=1&mybody=99'), bodyTry('?playtest=1&mybody=400')]).toEqual([{ as: null }, { as: 99 }, { as: null }]);
  });
  it('the shipped 0, no try: the body route is not asked and the bytes are today’s', async () => {
    phone(HIGH);
    const f = server({ may: true }), r = await loadRatedTuning({}, '?mybody=99', f as never);
    expect(f.mock.calls.map((c) => c[0])).toEqual(['/api/v1/creator/hoops']);
    expect(r.tuning).toEqual({ ...TODAY_TUNING });
  });
  it('allowed: their own tests, or a body at 99; not allowed: today, and the card says so', async () => {
    expect((await run(HIGH, '?playtest=1&mybody=me', { may: true })).athlete!.ratings.finishing).toBeGreaterThan(56);
    expect(saidLine()).toMatch(/^Trying it, this visit only\. From your body rating: Finishing \+\d+, Speed \+\d+, Defense \+\d+$/);
    expect((await run([], '?playtest=1&mybody=99', { may: true })).athlete!.ratings).toEqual({ ...NEUTRAL_RATINGS, finishing: 60, speed: 60, defense: 60 });
    for (const over of [{ may: false }, {}, null]) {
      expect((await run(HIGH, '?playtest=1&mybody=99', over)).tuning).toEqual({ ...TODAY_TUNING });
      expect(saidLine()).toBe('This try is not open for your account.');
    }
  });
  it('who may: the settings that already name the owner, else nobody', async () => {
    const env = (e: object) => e as NodeJS.ProcessEnv;
    expect(await mayTryBody('u1', env({ FEEL_PANEL_USERS: 'u0,u1' }))).toBe(true);
    expect(await mayTryBody('u1', env({}))).toBe(false);
    for (const [row, e, want] of [[{ role: 'player', email: 'A@b.test' }, { FEL_SCAN_OWNER_EMAILS: 'a@b.test' }, true], [{ role: 'player', email: 'c@b.test' }, { FEL_SCAN_OWNER_EMAILS: 'a@b.test' }, false],
      [{ role: 'player', email: null }, {}, false], [{ role: 'coach', email: 'a@b.test' }, {}, false], [{ role: 'admin', email: null }, {}, true], [{ role: 'owner', email: null }, {}, true]] as const) {
      user.row = row; expect(await mayTryBody('u1', env(e)), JSON.stringify([row, e])).toBe(want);
    }
  });
  it('the routes: a yes or no about the asker, and the key is the hash the page uses', async () => {
    vi.stubEnv('FEEL_PANEL_USERS', 'u1');
    expect(await (await TRY()).json()).toEqual({ may: true });
    expect((await (await GET()).json()).owner).toBe(OWNER);
    for (const id of ['u2', null]) { user.id = id; expect(await (await TRY()).json()).toEqual({ may: false }); }
  });
});

describe('what the start card says', () => {
  it('a body with nothing over 75 is told the rule, not a verdict', async () => {
    knobs.set('prq.casualOn', 1);
    await run(LOW);
    expect(saidLine()).toBe('Your body rating changes nothing in this game yet. A rating over 75 adds a little.');
  });
  it('nothing said is nothing drawn, and the line stands beside START, not inside Settings', async () => {
    await run(HIGH);
    expect(renderToStaticMarkup(createElement(BodyLine))).toBe('');
    const card = readFileSync('components/games/boot-splash.tsx', 'utf8');
    expect(card.indexOf('<BodyLine />')).toBeGreaterThan(card.indexOf('TAP TO START'));
    expect(card.indexOf('<BodyLine />')).toBeLessThan(card.indexOf('data-splash-options'));
  });
});
