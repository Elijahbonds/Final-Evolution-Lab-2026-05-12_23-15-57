// quality pass 6, item #43: THE 18+ CAMERA GATE, PROVED IN CODE. The plan asks for a check on the live site with real test
// accounts; a headless pass cannot do that, so THE LIVE-URL PROOF IS STILL OWED. What this file proves from the code:
//
//   QUICK SCREEN AND MEASURE (one page, /play/mirror/assess; ?run=full, ?run=jump, ?run=vertical): under 13, 13 to 17, "rather not
//   say" and no answer never reach the camera step, and the page's startCamera refuses before it touches the camera; 18 or older
//   reaches it. The account's age comes from a full birth date only, and an account without one is ASKED, never assumed adult.
//
//   THE MIRROR (/play/mirror): TODAY IT OPENS FOR EVERY SIGNED-IN ACCOUNT, an under-18 and an unknown age included. That is a
//   recorded decision (page.tsx: "THE MIRROR RUNS ON THE DEVICE FOR EVERYONE"), and it disagrees with plan item #43. The first Mirror
//   test below PINS today's behaviour so nobody reads it as covered; the rest prove the rule #43 describes, which is built and OFF
//   (MIRROR_CAMERA_ADULTS_ONLY, lib/mirror/cameraAgeGate.ts) until the owner decides.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { isValidElement, type ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ session: null as unknown, dobYear: null as number | null | undefined, readFails: false }));
vi.mock('next-auth', () => ({ getServerSession: async () => h.session }));
vi.mock('next/navigation', () => ({ redirect: (to: string) => { throw new Error(`NEXT_REDIRECT ${to}`); } }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/db', () => ({
  prisma: { user: { findUnique: async () => { if (h.readFails) throw new Error('db down'); return h.dobYear === undefined ? null : { id: 'u1', dobYear: h.dobYear }; } } },
}));
const { stub } = vi.hoisted(() => ({ stub: (displayName: string) => Object.assign(() => null, { displayName }) }));
vi.mock('@/app/play/mirror/_components/mirror-harness', () => ({ MirrorHarness: stub('MirrorHarness') }));
vi.mock('@/app/play/mirror/_components/health-intake-gate', () => ({ HealthIntakeGate: stub('HealthIntakeGate') }));

import MirrorPage from '@/app/play/mirror/page';
import { MirrorHarness } from '@/app/play/mirror/_components/mirror-harness';
import { MirrorAdultsOnly } from '@/app/play/mirror/_components/adults-only';
import { MIRROR_CAMERA_ADULTS_ONLY_ENV, mirrorCameraAdultsOnly, mirrorCameraAnswer } from '@/lib/mirror/cameraAgeGate';
import { youthGateFor } from '@/lib/mirror/screenCorrectives';
import { accountAgeBand } from '@/lib/screen/accountAge';
import { AGE_BANDS, type AgeBand } from '@/lib/screen/age';
import { PRE_START, preStep, type PreEvent, type PreState, type ScreenKind } from '@/lib/screen/flow';
import { cameraAllowed } from '@/lib/screen/store';

const ROOT = join(__dirname, '../..');
const NOW = new Date('2026-12-22T12:00:00Z');
const KINDS: readonly ScreenKind[] = ['full', 'jump', 'vertical'];   // the Quick Screen, the jump check, Measure my vertical
const KIDS: readonly AgeBand[] = ['under-13', '13-17', 'unknown'];

/** Every event the flow takes. */
const EVENTS: PreEvent[] = [
  ...KINDS.flatMap((kind): PreEvent[] => [{ type: 'start', kind }, ...AGE_BANDS.map((locked): PreEvent => ({ type: 'start', kind, locked }))]),
  ...AGE_BANDS.map((age): PreEvent => ({ type: 'age', age })),
  { type: 'grownUp' }, { type: 'back' }, { type: 'restart' }, { type: 'pain', hurts: false }, { type: 'pain', hurts: true },
  { type: 'takeoff', side: 'left' }, { type: 'takeoff', side: null }, { type: 'cameraOn' },
];
/** Every state any sequence of events can reach. */
function reachable(): PreState[] {
  const key = (s: PreState) => JSON.stringify([s.step, s.age, s.kind, s.gate?.ageBand ?? null]);
  const seen = new Map<string, PreState>([[key(PRE_START), PRE_START]]);
  let frontier = [PRE_START];
  while (frontier.length) {
    const next: PreState[] = [];
    for (const s of frontier) for (const e of EVENTS) {
      const t = preStep(s, e, NOW);
      if (!seen.has(key(t))) { seen.set(key(t), t); next.push(t); }
    }
    frontier = next;
  }
  return [...seen.values()];
}

describe('#43 Quick Screen and Measure: the camera step is 18 or older only', () => {
  const states = reachable();
  it('the search reaches the camera for all three runs (so the next test is not empty)', () => {
    for (const kind of KINDS) expect(states.some((s) => s.step === 'camera' && s.kind === kind)).toBe(true);
  });
  it('no reachable camera state belongs to under 13, 13 to 17, "rather not say" or no answer', () => {
    const cams = states.filter((s) => s.step === 'camera' || s.step === 'cameraInfo');
    expect(cams.length).toBeGreaterThan(0);
    for (const s of cams) { expect(s.age).toBe('18+'); expect(s.gate?.ageBand).toBe('18+'); }
  });
  it.each(KINDS.flatMap((kind) => KIDS.map((age) => [kind, age] as const)))('%s, %s: every button pressed in every order never opens the camera', (kind, age) => {
    let s = preStep(preStep(PRE_START, { type: 'start', kind }, NOW), { type: 'age', age }, NOW);
    for (const e of [{ type: 'cameraOn' }, { type: 'grownUp' }, { type: 'cameraOn' }, { type: 'pain', hurts: false }, { type: 'takeoff', side: 'left' }, { type: 'cameraOn' }] as PreEvent[]) {
      s = preStep(s, e, NOW);
      expect(s.step).not.toBe('camera');
      expect(s.step).not.toBe('cameraInfo');
    }
  });
  it.each(KINDS)('%s, 18 or older: reaches the camera', (kind) => {
    let s = preStep(preStep(PRE_START, { type: 'start', kind }, NOW), { type: 'age', age: '18+' }, NOW);
    for (const e of [{ type: 'pain', hurts: false }, { type: 'takeoff', side: 'left' }, { type: 'cameraOn' }] as PreEvent[]) s = preStep(s, e, NOW);
    expect(s.step).toBe('camera');
  });
  it('before any age answer the camera button does nothing', () => {
    expect(preStep(preStep(PRE_START, { type: 'start' }, NOW), { type: 'cameraOn' }, NOW).step).toBe('age');
  });
  it('cameraAllowed: only when every age the page holds is 18 or older; a missing one refuses', () => {
    expect(cameraAllowed('18+')).toBe(true);
    expect(cameraAllowed('18+', '18+', '18+')).toBe(true);
    for (const kid of [...KIDS, null, undefined]) {
      expect(cameraAllowed(kid)).toBe(false);
      expect(cameraAllowed('18+', kid)).toBe(false);
      expect(cameraAllowed(kid, '18+', '18+')).toBe(false);
    }
  });
  it('the account age: a full adult birth date is 18+, a teen is 13 to 17, and an account with no date is ASKED (null), never assumed', () => {
    expect(accountAgeBand('1990-05-01', NOW)).toBe('18+');
    expect(accountAgeBand('2010-05-01', NOW)).toBe('13-17');
    expect(accountAgeBand('2016-05-01', NOW)).toBe('under-13');
    expect(accountAgeBand('2008-12-23', NOW)).toBe('13-17');           // 18 tomorrow: not yet
    expect(accountAgeBand('2008-12-22', NOW)).toBe('18+');
    for (const none of [null, undefined, '', 'not a date', '2090-01-01']) expect(accountAgeBand(none, NOW)).toBeNull();
  });
  it('the page: startCamera checks the age before it touches the camera, and it is the only camera start', () => {
    const src = readFileSync(join(ROOT, 'app/play/mirror/assess/_components/assess-app.tsx'), 'utf8');
    const at = src.indexOf('const startCamera = useCallback(');
    expect(at).toBeGreaterThan(0);
    const body = src.slice(at, src.indexOf('}, [cleanup, draw]);', at));
    const check = body.indexOf('if (!cameraAllowed(preRef.current.age, readAge(tabStorage()), readSessionAge(tabStorage()))) { setPhase(\'noCamera\'); return; }');
    expect(check).toBeGreaterThan(0);
    expect(check).toBeLessThan(body.indexOf('screenPose()'));
    expect(check).toBeLessThan(body.indexOf('svc.start('));
    expect(src.match(/\.start\(model/g)).toHaveLength(1);              // one camera start in the page, the checked one
  });
  it('no file of the Quick Screen calls the camera API itself: it goes through the page\'s checked start', () => {
    const files: string[] = [];
    const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.tsx?$/.test(f)) files.push(p); } };
    walk(join(ROOT, 'app/play/mirror/assess')); walk(join(ROOT, 'app/screen'));
    expect(files.length).toBeGreaterThan(10);
    for (const f of files) {
      const code = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
      expect(/navigator\.mediaDevices|getUserMedia\s*\(/.test(code), f).toBe(false);
    }
  });
});

type El = ReactElement<{ children?: unknown }>;
function types(node: unknown, out: unknown[] = []): unknown[] {
  if (Array.isArray(node)) { for (const n of node) types(n, out); return out; }
  if (!isValidElement(node)) return out;
  out.push((node as El).type);
  return types((node as El).props.children, out);
}
const THIS_YEAR = new Date().getFullYear();
const render = async () => types(await MirrorPage({ searchParams: {} }));

describe('#43 the Mirror', () => {
  beforeEach(() => { h.session = { user: { id: 'u1' } }; h.dobYear = null; h.readFails = false; delete process.env[MIRROR_CAMERA_ADULTS_ONLY_ENV]; vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'warn').mockImplementation(() => {}); });
  afterEach(() => { delete process.env[MIRROR_CAMERA_ADULTS_ONLY_ENV]; vi.restoreAllMocks(); });

  it('signed out: no Mirror at all (sent to sign in)', async () => {
    h.session = null;
    await expect(render()).rejects.toThrow(/NEXT_REDIRECT/);
  });

  it('TODAY (switch off, the default): the Mirror is rendered for an under-18 and an unknown-age account. NOT the rule #43 describes: an owner decision is owed', async () => {
    expect(mirrorCameraAdultsOnly()).toBe(false);
    for (const dobYear of [THIS_YEAR - 15, null, THIS_YEAR - 30]) {
      h.dobYear = dobYear;
      expect(await render(), String(dobYear)).toContain(MirrorHarness);
    }
  });

  describe('with MIRROR_CAMERA_ADULTS_ONLY on', () => {
    beforeEach(() => { process.env[MIRROR_CAMERA_ADULTS_ONLY_ENV] = '1'; });
    it.each([
      ['a 15-year-old', THIS_YEAR - 15], ['a 17-year-old', THIS_YEAR - 17], ['a year gap of exactly 18 (may still be 17)', THIS_YEAR - 18],
      ['no birth year on file', null], ['an unreadable year', 0], ['no user row', undefined],
    ] as const)('%s: the camera-free card, and the harness is never built', async (_name, dobYear) => {
      h.dobYear = dobYear;
      const t = await render();
      expect(t).toContain(MirrorAdultsOnly);
      expect(t).not.toContain(MirrorHarness);
    });
    it('a failed read of the account is refused too (fails closed)', async () => {
      h.readFails = true;
      const t = await render();
      expect(t).toContain(MirrorAdultsOnly);
      expect(t).not.toContain(MirrorHarness);
    });
    it('a verified adult gets the Mirror', async () => {
      h.dobYear = THIS_YEAR - 19;
      const t = await render();
      expect(t).toContain(MirrorHarness);
      expect(t).not.toContain(MirrorAdultsOnly);
    });
  });

  it('the rule itself: on, only a verified adult opens it; anything else, a missing value included, is refused', () => {
    expect(mirrorCameraAnswer(null, true)).toBe('open');
    for (const y of ['minor', 'unknownAge', undefined] as const) expect(mirrorCameraAnswer(y, true)).toBe('refused');
    expect(mirrorCameraAnswer(youthGateFor(THIS_YEAR - 18), true)).toBe('refused');
    expect(mirrorCameraAnswer(youthGateFor(THIS_YEAR - 19), true)).toBe('open');
    for (const y of [null, 'minor', 'unknownAge', undefined] as const) expect(mirrorCameraAnswer(y, false)).toBe('open');   // off = today
  });
  it('the switch reads only its own on-words, and is off for anything else', () => {
    for (const v of ['1', 'true', 'on', 'yes', ' TRUE ']) expect(mirrorCameraAdultsOnly({ [MIRROR_CAMERA_ADULTS_ONLY_ENV]: v })).toBe(true);
    for (const v of [undefined, '', '0', 'false', 'off', 'maybe']) expect(mirrorCameraAdultsOnly({ [MIRROR_CAMERA_ADULTS_ONLY_ENV]: v })).toBe(false);
  });
  it('the Mirror has ONE camera opener (use-mirror-camera.ts), imported only by the harness the page gate stands in front of', () => {
    const dir = join(ROOT, 'app/play/mirror/_components');
    const openers = readdirSync(dir).filter((f) => /\.tsx?$/.test(f) && /getUserMedia\s*\(/.test(readFileSync(join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')));
    expect(openers).toEqual(['use-mirror-camera.ts']);
    const importers = readdirSync(dir).filter((f) => /from '\.\/use-mirror-camera'/.test(readFileSync(join(dir, f), 'utf8')));
    expect(importers).toEqual(['mirror-harness.tsx']);
    const page = readFileSync(join(ROOT, 'app/play/mirror/page.tsx'), 'utf8');
    expect(page.indexOf("=== 'refused'")).toBeGreaterThan(0);
    expect(page.indexOf("=== 'refused'")).toBeLessThan(page.indexOf('<MirrorHarness'));
  });
  it('the card asks for no camera and shows no number', () => {
    const src = readFileSync(join(ROOT, 'app/play/mirror/_components/adults-only.tsx'), 'utf8');
    expect(src).not.toMatch(/getUserMedia|use-mirror-camera|mirror-harness|'use client'/);
  });
});
