// PASS-1 (gameplay audit 2026-12-02): the release sites read their contest from hoops/shotReport, not inline. New scan test only;
// Site 5 (the 3v3 teammate's shot) moved in a follow-up once the owner approved editing threevthreeMate.test.ts:109-110
// (2026-12-02 1:32 PM PT); that is the lane's only existing-test edit.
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
    for (const site of ['threeMyJumper', 'threeMateShot', 'threeRivalRelease', 'threeRivalDunk']) expect(count(three, new RegExp(`shotReport\\(\\{ site: '${site}'`, 'g'))).toBe(1);
  });
  it('the moved formulas are gone from the mode files (the report owns them)', () => {
    for (const src of [one, three]) {
      expect(src).not.toMatch(/handUpContest\(/);
      expect(src).not.toMatch(/groundContest\(/);
      expect(src).not.toMatch(/contestFrom\(/);
      expect(src).not.toMatch(/\* 0\.5 \+ ground \+ \(myJumpAge <= HAND_UP_SEC \? 0\.3 : 0\)/);
    }
    for (const src of [one, three]) {
      expect(src).not.toMatch(/proximityContest01\(/);
      expect(src).not.toMatch(/oneContestOn\(/);
      expect(src).not.toMatch(/contestOn\(/);
    }
  });
  it('3v3 · the teammate\'s shot reads the report: the same nearest-rival distance, the live rivals only, and both values from it', () => {
    const shoots = three.slice(three.indexOf('async function teammateShoots('), three.indexOf('async function resolveMyShot('));
    expect(shoots).toMatch(/const rep = shotReport\(\{ site: 'threeMateShot', nearestDist: Math\.min\(\.\.\.foes\.map\(\(f\) => distXZ\(f\.char\.root\.position, body\.char\.root\.position\)\)\),/);
    expect(shoots).toMatch(/bodies: foes\.filter\(\(f\) => f\.stunSec === 0 && !f\.floored\)\.map\(\(f\) => contestBody\(f, body\.char\.root\.position\)\) \}\);/);
    expect(shoots).toMatch(/const mateContestOld = rep\.oldContest;/);
    expect(shoots).toMatch(/const mateContest = rep\.contest;/);
  });
  it('the report is pure: no dice, no scene, no HUD', () => {
    expect(report).not.toMatch(/Math\.random|putHud|bannerFlash|console\.|scene/);
  });
  it('the dunk sites never read the one-model knob (they never had a one-model path)', () => {
    const dunk = report.slice(report.indexOf("case 'oneRivalDunk':"), report.indexOf("case 'threeMyJumper':"));
    expect(dunk).not.toMatch(/one\(\)/);
  });
});
