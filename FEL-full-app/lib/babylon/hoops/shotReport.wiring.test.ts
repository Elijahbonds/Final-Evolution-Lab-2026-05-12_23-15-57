// PASS-1 (gameplay audit 2026-12-02): the release sites read their contest from hoops/shotReport, not inline. New scan test only;
// no existing test is changed. The 3v3 teammate's shot stays inline for now: threevthreeMate.test.ts:109-110 pins those two lines
// (moving it needs the owner's words for that test edit) — shotReport.parity.test.ts proves the report agrees with it.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const strip = (s: string): string => s.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
const one = strip(readFileSync('lib/babylon/modes/OneVOneMode.ts', 'utf8'));
const three = strip(readFileSync('lib/babylon/modes/ThreeVThreeMode.ts', 'utf8'));
const report = strip(readFileSync('lib/babylon/hoops/shotReport.ts', 'utf8'));
const count = (s: string, re: RegExp): number => (s.match(re) ?? []).length;

describe('hoops/shotReport wiring', () => {
  it('1v1 calls the report for my jumper, the rival\'s release and the rival\'s dunk — once each', () => {
    for (const site of ['oneMyJumper', 'oneRivalRelease', 'oneRivalDunk']) expect(count(one, new RegExp(`shotReport\\(\\{ site: '${site}'`, 'g'))).toBe(1);
  });
  it('3v3 calls the report for my jumper, the rival\'s release and the rival\'s dunk — once each', () => {
    for (const site of ['threeMyJumper', 'threeRivalRelease', 'threeRivalDunk']) expect(count(three, new RegExp(`shotReport\\(\\{ site: '${site}'`, 'g'))).toBe(1);
  });
  it('the moved formulas are gone from the mode files (the report owns them)', () => {
    for (const src of [one, three]) {
      expect(src).not.toMatch(/handUpContest\(/);
      expect(src).not.toMatch(/groundContest\(/);
      expect(src).not.toMatch(/contestFrom\(/);
      expect(src).not.toMatch(/\* 0\.5 \+ ground \+ \(myJumpAge <= HAND_UP_SEC \? 0\.3 : 0\)/);
    }
    expect(one).not.toMatch(/proximityContest01\(/);
    expect(one).not.toMatch(/oneContestOn\(/);
    // 3v3: only the teammate's shot (pinned, see above) still reads proximityContest01 / oneContestOn inline
    expect(count(three, /proximityContest01\(/g)).toBe(1);
    expect(count(three, /oneContestOn\(\)/g)).toBe(1);
    expect(three).toMatch(/const mateContest = oneContestOn\(\) \? contestOn\(/);
  });
  it('the report is pure: no dice, no scene, no HUD', () => {
    expect(report).not.toMatch(/Math\.random|putHud|bannerFlash|console\.|scene/);
  });
  it('the dunk sites never read the one-model knob (they never had a one-model path)', () => {
    const dunk = report.slice(report.indexOf("case 'oneRivalDunk':"), report.indexOf("case 'threeMyJumper':"));
    expect(dunk).not.toMatch(/one\(\)/);
  });
});
