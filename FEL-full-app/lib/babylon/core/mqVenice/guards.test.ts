// MQ-VEN global guards (VENICE-DUNK-10-PHASE.md §3 P1, owned by P1 and run by every later phase): MQ-VEN-1 (off is today's dunk: every
// ledger call behind its switch, no ledger made), MQ-VEN-5 (every switch defaults off and reads off in staked / ranked / challenge
// play), MQ-VEN-6 (no brand names, no body numbers in MQ copy), MQ-VEN-7 (the Flight Night contract).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { MQ_VEN_COPY, MQ_VEN_P1_INPUT_LEDGER, MQ_VEN_SWITCHES, mqVenOn, mqVenP1On } from './flags';
import { ledgerInputOf } from './inputLedger';
import { FEEL_KNOBS, FEEL_KNOB_BY_ID } from '../../../feel-panel/knobs';
import { FEEL_STORAGE_KEY, resetFeelForTests, setFeelSession, setFeelUser } from '../../../feel-panel/feel';
import { feelSessionBlock } from '../../../feel-panel/sessionGate';

const DIR = 'lib/babylon/core/mqVenice';
const DUNK_MODE = 'lib/babylon/modes/DunkMode.ts';
const read = (p: string): string => readFileSync(p, 'utf8');
const sources = (): string[] => readdirSync(DIR).filter((n) => /\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n)).map((n) => join(DIR, n));
const testFiles = (): string[] => readdirSync(DIR).filter((n) => /\.test\.tsx?$/.test(n)).map((n) => join(DIR, n));

class FakeStorage {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
}
const g = globalThis as { window?: unknown };
let ls: FakeStorage;
beforeEach(() => { resetFeelForTests(); ls = new FakeStorage(); g.window = { localStorage: ls }; });
afterEach(() => { resetFeelForTests(); delete g.window; });
/** Every MQ knob held at 1 on this device, the panel open for this user, an unpaid playtest page. */
const allOn = () => {
  ls.m.set(FEEL_STORAGE_KEY, JSON.stringify(Object.fromEntries(MQ_VEN_SWITCHES.map((s) => [s.knob, 1]))));
  setFeelUser(true); setFeelSession(feelSessionBlock('/play/dunk', '?playtest=1'));
};

describe('MQ-VEN-1: with the knob at 0 the dunk is today\'s — every ledger call behind mqVenP1On(), and no ledger is made', () => {
  const src = read(DUNK_MODE), lines = src.split('\n');
  it('every mqL() / mqSnap() call in DunkMode sits on a line behind mqVenP1On()', () => {
    const calls = lines.filter((l) => /\bmqL\(\)|\bmqSnap\(\)/.test(l) && !/^\s*const mq(L|Snap) = /.test(l));
    expect(calls.length).toBeGreaterThanOrEqual(15);
    for (const l of calls) expect(l, l.trim()).toMatch(/if \(mqVenP1On\(\)( && [^)]*\)?)?\) mqL\(\)\./);
  });
  it('the ledger is made in one place, lazily (??=), and nowhere else', () => {
    expect(src.match(/new InputLedger\(/g)).toHaveLength(1);
    expect(lines.filter((l) => /\bmqLedger\b/.test(l)).map((l) => l.trim().slice(0, 40))).toEqual([
      'let mqLedger: InputLedger | null = null;', 'const mqL = (): InputLedger => (mqLedger',
    ]);
    expect(src).toMatch(/const mqL = \(\): InputLedger => \(mqLedger \?\?= exposeDunkLedger\(new InputLedger\(\)/);
  });
  it('the knob ships at 0 and reads off with no override, on any page', () => {
    expect(MQ_VEN_P1_INPUT_LEDGER).toBe(0);
    for (const q of ['', '?playtest=1', '?arena=abc']) expect(mqVenP1On(q), q).toBe(false);
  });
  it('the refusal hook only adds in front: the line still plays the tick and raises the same line', () => {
    const r = lines.filter((l) => l.includes('function refuse(ctx: ModeContext, why: string): void {'));
    expect(r).toHaveLength(1);
    expect(r[0].replace('if (mqVenP1On()) mqL().refused(why); ', '')).toBe(
      "  function refuse(ctx: ModeContext, why: string): void { SoundKit.play('uiTick', { pitch: 0.6, volume: 0.35 }); flash(ctx, why, 700); }");
  });
});

describe('MQ-VEN-5: every mqVenice.* knob defaults to 0, and reads 0 in staked, ranked and challenge play', () => {
  it('the catalogue rows and the switch list agree, all at def 0, in the "Venice · quality pass" group', () => {
    const rows = FEEL_KNOBS.filter((k) => k.id.startsWith('mqVenice.'));
    expect(rows.map((k) => k.id).sort()).toEqual(MQ_VEN_SWITCHES.map((s) => s.knob).sort());
    for (const k of rows) {
      expect(k.def, k.id).toBe(0);
      expect([k.min, k.max, k.step], k.id).toEqual([0, 1, 1]);
      expect(k.group, k.id).toBe('Venice · quality pass');
      expect(k.source.startsWith('lib/babylon/core/mqVenice/flags.ts '), k.id).toBe(true);
    }
    for (const s of MQ_VEN_SWITCHES) {
      expect(s.def, s.knob).toBe(0);
      expect(FEEL_KNOB_BY_ID.get(s.knob)?.def, s.knob).toBe(s.def);
      expect(s.flag, s.knob).toMatch(/^fel\.mq\.venice\.p\d+\.[a-z][a-zA-Z]+$/);
    }
  });
  it('held at 1 on an unpaid playtest they read on; under ?arena= ?mp= ?c= ?signature= ?ranked they read off', () => {
    allOn();
    for (const s of MQ_VEN_SWITCHES) {
      expect(s.on('?playtest=1'), `${s.knob} playtest`).toBe(true);
      for (const q of ['?arena=duel1', '?mp=room7', '?c=link42', '?signature=ladder', '?ranked', '?playtest=1&arena=duel1', '?playtest=1&ranked=1']) {
        expect(s.on(q), `${s.knob} ${q}`).toBe(false);
      }
    }
  });
  it('the shared gate: the knob read first, then the run', () => {
    expect(mqVenOn(0, '')).toBe(false);
    expect(mqVenOn(1, '')).toBe(true);
    expect(mqVenOn(1, '?ranked')).toBe(false);
    expect(mqVenOn(1, '?arena=')).toBe(true);   // an empty ?arena= stakes nothing (DunkField.isStakedRun)
    expect(mqVenOn(Number.NaN, '')).toBe(false);
  });
});

// game and console names (word list); the scan reads MQ sources, MQ copy, the MQ knob rows, MQ test names and DunkMode's MQ lines
const BRANDS = [
  '2K', 'NBA', 'PlayStation', 'PS4', 'PS5', 'Xbox', 'Nintendo', 'Wii', 'GameCube', 'Sega', 'Atari', 'Steam', 'THPS', 'Tony Hawk',
  'Souls', 'Elden', 'FromSoftware', 'Madden', 'FIFA', 'Fortnite', 'Street Fighter', 'Tekken', 'Mortal Kombat', 'Call of Duty',
  'Zelda', 'Mario', 'Sonic', 'DualShock', 'DualSense', 'Joy-Con', 'EA Sports',
];
const BRAND_RE = new RegExp(`(^|[^A-Za-z0-9])(${BRANDS.map((b) => b.replace(/[-]/g, '\\-')).join('|')})(?![A-Za-z0-9])`, 'i');
const BODY_RE = /\d\s*(cm|in|inches)\b|\bvertical\b|\bheight\b/i;
const testNames = (): string[] => testFiles().flatMap((f) => [...read(f).matchAll(/\b(?:describe|it)\(\s*(['"`])((?:\\.|(?!\1).)*)\1/g)].map((m) => m[2]));
const mqKnobCopy = (): string[] => FEEL_KNOBS.filter((k) => k.id.startsWith('mqVenice.')).flatMap((k) => [k.label, k.hint]);

describe('MQ-VEN-6: no game or console brand names, and no height, vertical or body numbers in MQ copy', () => {
  it('core/mqVenice sources, MQ copy, MQ knob rows and DunkMode\'s MQ lines name no game or console', () => {
    for (const f of sources()) expect(BRAND_RE.exec(read(f))?.[2] ?? null, f).toBeNull();
    for (const t of [...Object.values(MQ_VEN_COPY), ...mqKnobCopy()]) expect(BRAND_RE.exec(t)?.[2] ?? null, t).toBeNull();
    for (const l of read(DUNK_MODE).split('\n').filter((x) => /MQ-VEN|mqVen|mqL\(|mqSnap|mqLedger/.test(x))) expect(BRAND_RE.exec(l)?.[2] ?? null, l.trim()).toBeNull();
  });
  it('MQ test names name no game or console', () => {
    const names = testNames();
    expect(names.length).toBeGreaterThan(20);
    for (const n of names) expect(BRAND_RE.exec(n)?.[2] ?? null, n).toBeNull();
  });
  it('no MQ copy string carries a height, a vertical or a body number', () => {
    for (const t of [...Object.values(MQ_VEN_COPY), ...mqKnobCopy()]) expect(BODY_RE.test(t), t).toBe(false);
    expect(BODY_RE.test('jumped 30 in')).toBe(true);   // the scan itself bites
    expect(BRAND_RE.test('a souls-like pass')).toBe(true);
  });
});

describe('MQ-VEN-7: the Flight Night contract', () => {
  it('nothing under core/mqVenice imports the adventure, story or combat modules (or Babylon)', () => {
    for (const f of sources()) {
      const specs = [...read(f).matchAll(/^\s*import[^'"]*['"]([^'"]+)['"]/gm)].map((m) => m[1]);
      for (const s of specs) {
        expect(s, `${f} → ${s}`).not.toMatch(/adventure|story|combat|brawl|souls/i);
        expect(s, `${f} → ${s}`).not.toMatch(/@babylonjs/);
      }
    }
    expect([...read(join(DIR, 'inputLedger.ts')).matchAll(/^import .*$/gm)].map((m) => m[0])).toEqual(["import type { FelInput } from '../InputBus';"]);
  });
  it('DunkMode stays the dunk contest: modeId \'dunk\', the contest camera', () => {
    const ids = [...read(DUNK_MODE).matchAll(/modeId: '([^']+)'/g)].map((m) => m[1]);
    expect(ids).toEqual(['dunk']);
    expect(read(DUNK_MODE)).toContain("modeId: 'dunk', mood: 'goldenHour', camPreset: 'contest'");
  });
  it('the one-button path has no new action: the inputs DunkMode reads and the body\'s verbs are as at d331c47f', () => {
    const src = read(DUNK_MODE);
    expect([...new Set([...src.matchAll(/e\.btn === '([A-Z0-9]+)'/g)].map((m) => m[1]))].sort()).toEqual(['A', 'B', 'L1', 'R1', 'X', 'Y']);
    expect([...new Set([...src.matchAll(/e\.side === '([LR])'/g)].map((m) => m[1]))].sort()).toEqual(['L', 'R']);
    const body = read('lib/move/dunkBody.ts');
    const block = body.slice(body.indexOf('export const DUNK_BODY'), body.indexOf('};', body.indexOf('export const DUNK_BODY')));
    expect([...block.matchAll(/verb: '([^']+)'/g)].map((m) => m[1])).toEqual(['RUN', 'GATHER', 'TAKE OFF', 'SLAM']);
    expect([...(block.match(/claims: \[([^\]]*)\]/)?.[1] ?? '').matchAll(/'([^']+)'/g)]).toHaveLength(9);
    // the ledger listens to those inputs only — it adds none
    for (const b of ['SELECT', 'START', 'LS', 'RS'] as const) for (const p of ['approach', 'charge', 'cinematic']) expect(ledgerInputOf({ t: 'button', btn: b, pressed: true }, p)).toBeNull();
  });
});
