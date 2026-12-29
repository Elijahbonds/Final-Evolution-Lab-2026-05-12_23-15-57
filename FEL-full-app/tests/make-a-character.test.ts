import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { BUILDS, COLOURS, EYES, HAIR_COLOURS, ROLES, SKINS, checkCharacter } from '@/scripts/avatar/hero-one/character';
import { ATHLETE_ROSTER } from '@/lib/babylon/core/athleteRoster';

// The short spec for a new character (docs/MAKE-A-CHARACTER.md): what it accepts, and that a mistake is answered with what would be right.
const FILE = path.join(process.cwd(), 'scripts/avatar/hero-one/specs/people/example.json');
type Spec = Record<string, unknown> & { face: Record<string, unknown>; hair: Record<string, unknown>; kit: Record<string, unknown> };
const example = (): Spec => JSON.parse(fs.readFileSync(FILE, 'utf8')) as Spec;
const run = (change: (s: Spec) => void) => { const s = example(); change(s); return checkCharacter(JSON.stringify(s)); };

describe('a short spec for a new character', () => {
  it('the worked example is ready to build, and the same file gives the same full spec', () => {
    const a = run(() => {}); expect(a.errors).toEqual([]); expect(a.full).not.toBeNull(); expect(JSON.stringify(a.full)).toBe(JSON.stringify(run(() => {}).full));
  });
  it('only what is needed is enough', () => {
    const c = checkCharacter(JSON.stringify({ name: 'min', sex: 'woman', roots: { african: 100 }, skin: 'dark', hair: { style: 'cornrows' }, kit: { number: 0, main: 'green' } })); expect(c.errors).toEqual([]); expect(c.full).not.toBeNull();
  });
  it('every named choice builds, and every slider at both ends', () => {
    for (const v of BUILDS) for (const sex of ['man', 'woman']) expect(run((s) => { s.build = v; s.sex = sex; if (sex === 'woman') delete s.beard; }).errors, v).toEqual([]);
    for (const v of Object.keys(SKINS)) expect(run((s) => { s.skin = v; }).errors, v).toEqual([]);
    for (const v of Object.keys(EYES)) expect(run((s) => { s.eyes = v; }).errors, v).toEqual([]);
    for (const v of Object.keys(HAIR_COLOURS)) expect(run((s) => { s.hair.colour = v; }).errors, v).toEqual([]);
    for (const v of Object.keys(COLOURS)) expect(run((s) => { s.kit.main = v; s.kit.trim = ['white', 'cream', 'yellow', 'gold', 'lime', 'sky', 'grey', 'pink', 'orange'].includes(v) ? 'black' : 'white'; }).errors, v).toEqual([]);
    for (const e of [-3, 3]) { const f = run((s) => { for (const k of ['jaw_width', 'chin', 'cheekbones', 'cheeks', 'nose_width', 'nose_length', 'nose_bridge', 'lips', 'mouth_width', 'eye_size', 'eye_tilt']) s.face[k] = e; }); expect(f.errors).toEqual([]); for (const w of Object.values(f.full!.face as Record<string, number>)) expect(Math.abs(w)).toBeLessThanOrEqual(1.1); }
  });
  it('an opponent, an age and shorts of another colour build, and an opponent says so in the full spec', () => {
    const c = run((s) => { s.role = 'opponent'; s.age = 52; s.kit.shorts = 'red'; s.hair = { style: 'none' }; }); expect(c.errors).toEqual([]); expect(c.full).toMatchObject({ role: 'opponent', hair: { style: 'none' } }); expect(JSON.stringify(c.full)).toContain('"old"');
    expect(run(() => {}).full).not.toHaveProperty('role'); expect(run((s) => { s.age = 12; }).errors.join()).toContain('between 18 and 60');
  });
  it('the 24 opponents: every spec is ready to build, each number is worn once, and each keeps a name the game has', () => {
    const dir = path.join(process.cwd(), 'scripts/avatar/hero-one/specs/rivals'), files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')); expect(files).toHaveLength(24);
    const nums = files.map((f) => { const raw = fs.readFileSync(path.join(dir, f), 'utf8'), c = checkCharacter(raw), s = JSON.parse(raw) as Spec; expect(c.errors, f).toEqual([]); expect(`${String(s.name)}.json`).toBe(f); expect(s.role, f).toBe('opponent'); expect(ATHLETE_ROSTER.some((a) => a.key === s.name), f).toBe(true); return s.kit.number; });
    expect(new Set(nums).size).toBe(24);
  });
  it('every digit has a drawn shape, so any number from 0 to 99 can be on a shirt', () => {
    const py = fs.readFileSync(path.join(process.cwd(), 'scripts/avatar/hero-one/cloth_maps.py'), 'utf8'); for (const d of '0123456789FEL') expect(py, d).toContain(`    '${d}': [[(`);
  });
  it('a misspelt word, a wrong field, a wrong sum and a wrong number are each said, with the answer', () => {
    const e = run((s) => { s.skin = 'drak'; (s as Record<string, unknown>).hiar = {}; s.roots = { african: 50, european: 30 }; s.kit.number = 120; s.face.lips = 9; }).errors.join('\n');
    expect(e).toContain('Did you mean "dark"?'); expect(e).toContain('Did you mean "hair"?'); expect(e).toContain('add 20 more'); expect(e).toContain('whole number from 0 to 99'); expect(e).toContain('between -3 and 3');
  });
  it('what cannot work is refused: a number nobody can read, stubble on her, a fade under cornrows, a name in use', () => {
    expect(run((s) => { s.kit.trim = 'black'; }).errors.join()).toContain('would not be readable'); expect(run((s) => { s.sex = 'woman'; }).errors.join()).toContain('beard only works for a man');
    expect(run((s) => { s.hair.style = 'cornrows'; }).errors.join()).toContain('cornrows cover the sides'); expect(run((s) => { s.name = 'hero-one'; }).errors.join()).toContain('already a character');
  });
  it('a file that is not finished JSON says which line', () => { const c = checkCharacter('{\n "name": "a"\n "sex": "man"\n}'); expect(c.errors[0]).toContain('line 3'); expect(c.full).toBeNull(); });
  it('the page lists every choice the check knows', () => {
    const doc = fs.readFileSync(path.join(process.cwd(), 'docs/MAKE-A-CHARACTER.md'), 'utf8'); for (const w of [...ROLES, ...BUILDS, ...Object.keys(SKINS), ...Object.keys(EYES), ...Object.keys(HAIR_COLOURS), ...Object.keys(COLOURS)]) expect(doc, w).toContain(`\`${w}\``);
  });
});
