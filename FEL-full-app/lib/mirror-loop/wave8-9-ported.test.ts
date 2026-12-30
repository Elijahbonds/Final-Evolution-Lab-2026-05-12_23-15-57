// Ported wave 8-9 coverage (kept out of existing test files on main 17afe2b79).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FEEL_KNOBS } from '@/lib/feel-panel/knobs';
import { LATE_DRESSING } from '@/lib/babylon/core/lateDressing';

const ROOT = join(__dirname, '../..');
const strip = (f: string) =>
  readFileSync(join(ROOT, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('wave 9 ported coverage (net-new test file)', () => {
  it('perf.lateDressing ships OFF (0) and matches LATE_DRESSING', () => {
    const row = FEEL_KNOBS.find((k) => k.id === 'perf.lateDressing');
    expect(row).toBeDefined();
    expect(row!.def).toBe(LATE_DRESSING);
    expect(LATE_DRESSING).toBe(0);
  });

  it('level-ask is the only control in capture-guide and asks motion permission only inside its click handler', () => {
    const ask = strip('components/mirror-loop/level-ask.tsx');
    expect((ask.match(/<button/g) ?? []).length).toBe(1);
    expect(ask).toMatch(/<button type="button" onClick=\{ask\}/);
    expect(ask).not.toMatch(/disabled|<input|<a\b/);
    expect((ask.match(/const ask = /g) ?? []).length).toBe(1);
    expect((ask.match(/\{ask\}/g) ?? []).length).toBe(1);
    expect(ask).not.toMatch(/\bask\(\)/);
    const handler = /const ask = \(\) => \{([^\n]*)\};\n/.exec(ask)![1];
    expect((handler.match(/askMotion\(/g) ?? []).length).toBe(2);
    expect((ask.match(/askMotion\(/g) ?? []).length).toBe(2);
    expect(ask).not.toMatch(/requestPermission/);
    expect(ask).not.toMatch(/useEffect|useLayoutEffect|setTimeout|setInterval|requestAnimationFrame|addEventListener|autoFocus/);
    const lib = strip('lib/mirror-loop/levelPermission.ts');
    const body = /export function askMotion\([\s\S]*?\n\}\n/.exec(lib)![0];
    expect(body).toMatch(/\.call\(win!\.DeviceOrientationEvent\)/);
    expect((lib.match(/\.call\(|\.apply\(|requestPermission\(/g) ?? []).length).toBe(1);
    expect(lib.replace(body, '')).not.toMatch(/\.call\(|\.apply\(|requestPermission\(/);
    const guide = strip('components/mirror-loop/capture-guide.tsx');
    expect(guide).not.toMatch(/askMotion/);
    expect((guide.match(/<LevelAsk\b/g) ?? []).length).toBe(1);
  });
});
