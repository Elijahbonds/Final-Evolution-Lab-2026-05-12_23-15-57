// NO LINE OVER 200 CHARACTERS IN THE BIG HOOPS MODES (docs/QUALITY-PLAN.md Q23, and section 8's "file size" guard).
// A formatting-only pass (scripts/probes/quality-p5/wrap-long-lines.mts) broke the long lines of the 1v1 and 3v3 modes at token
// ends, with the compiled program byte-identical before and after. What is left over 200 is counted here and CAN ONLY FALL:
//   - lines a test quotes (existing tests are not edited; scripts/probes/quality-p5/q23-held-lines.txt lists them),
//   - lines that are one long string or template (a console line), which cannot be broken without changing the program.
// The Dunk's file is not counted: it was not part of this pass.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LIMIT, stripped, wrapSource } from '../../scripts/probes/quality-p5/wrap-long-lines.mts';

const ROOT = join(__dirname, '..', '..');
const over = (f: string) => readFileSync(join(ROOT, f), 'utf8').split('\n').filter((l) => l.length > LIMIT).length;

/** file → lines over 200 after the pass of 2026-12-29 (before it: 194 and 250). Lower it when a line is shortened. */
const CEILING: Record<string, number> = {
  'lib/babylon/modes/OneVOneMode.ts': 56,
  'lib/babylon/modes/ThreeVThreeMode.ts': 62,
};

describe('long lines in the hoops modes only fall', () => {
  for (const [f, max] of Object.entries(CEILING)) {
    it(`${f}: at most ${max} lines over ${LIMIT} characters`, () => { expect(over(f)).toBeLessThanOrEqual(max); });
  }
});

describe('the wrap is formatting only (controls)', () => {
  const pad = (n: number) => 'x'.repeat(n);
  const long = `const a = { one: 1, two: 2 }; const ${pad(80)} = a.one + a.two; const ${pad(70)}2 = [a.one, a.two, 3, 4]; if (a.one && a.two) { console.log('${pad(20)}'); }   // why this line is here, said in a few words`;

  it('a long line is broken under the limit and the compiled program is the same', () => {
    expect(long.length).toBeGreaterThan(LIMIT);
    const { out, changed, left } = wrapSource(long);
    expect(changed).toBe(1);
    expect(left).toEqual([]);
    expect(out.split('\n').every((l) => l.length <= LIMIT)).toBe(true);
    expect(stripped(out)).toBe(stripped(long));
    expect(out).toContain('// why this line is here, said in a few words');   // the comment is kept, whole
  });

  it('the proof sees a changed program (known bad): one dropped token is not "identical"', () => {
    expect(stripped(long.replace('a.one + a.two', 'a.one - a.two'))).not.toBe(stripped(long));
  });

  it('a break never lands inside a string or a template', () => {
    const s = `const msg = \`${pad(60)}, ${pad(60)}; ${pad(60)} && ${pad(60)}\`; const k = 1;`;
    const { out } = wrapSource(s);
    expect(stripped(out)).toBe(stripped(s));
    expect(out.split('\n').length).toBe(2);                    // broken once, after the template's own `;`
    expect(out.split('\n')[0].endsWith('`;')).toBe(true);
  });

  it('a line with a directive comment and a line a test quotes are left alone', () => {
    const d = `const a = 1; const ${pad(190)} = 2;   // eslint-disable-line no-unused-vars`;
    expect(wrapSource(d).out).toBe(d);
    expect(wrapSource(long, 'x.ts', new Set([long])).out).toBe(long);
  });
});
