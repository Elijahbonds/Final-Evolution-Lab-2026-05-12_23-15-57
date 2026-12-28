// quality pass 9 (plan Phase 2, the rig fixes; `chars.rigSafeFit`). The rest numbers of every body on disk, checked, and the
// known defects pinned by name: this list is the Blender to-do (docs/CHARACTERS-ART-BRIEF.md). A body joining or leaving
// it fails here, so a new export is measured before it ships and a fixed one is taken off the list on purpose.
import { existsSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { describe, expect, it } from 'vitest';
import { defaultFiles, measureGlb } from '../../../scripts/probes/_characters-measure.mts';
import { CHARS_RIG_SAFE_FIT, HEAD_ABOVE_NECK_MIN_SHARE, RIG_FINDING_WORDS, rigFindings, rigSafeFitOn, staleHeadJoint, type RigFacts } from './rigSanity';

const facts = (o: Partial<RigFacts> = {}): RigFacts => ({
  joints: 22, missingBones: [], hipsY: 0.958, neckY: 1.478, headY: 1.512, armL: 0.486, armR: 0.486, legL: 0.844, legR: 0.844, armDropDeg: 1.6, ...o,
});

describe('rig sanity, the checks', () => {
  it('the switch ships off', () => {
    expect(CHARS_RIG_SAFE_FIT).toBe(0);
    expect(rigSafeFitOn()).toBe(false);
  });

  it('a Head joint at or under the Neck joint is stale; a placed one is not; the same at any size', () => {
    expect(staleHeadJoint(0.958, 1.478, 1.512)).toBe(false);   // the male kit
    expect(staleHeadJoint(0.962, 1.694, 1.555)).toBe(true);    // the rival kite: 0.139 m under
    expect(staleHeadJoint(1.008, 1.635, 1.632)).toBe(true);    // the rival echo: 3 mm under
    expect(staleHeadJoint(0.878, 1.478, 1.42)).toBe(true);     // the female kit as it ships
    expect(staleHeadJoint(0.886, 1.386, 1.416)).toBe(false);   // her re-rig
    expect(staleHeadJoint(1.019, 1.597, 1.608)).toBe(true);    // the rival sol: 11 mm above, where a placed joint sits 34 mm or more
    for (const s of [0.001, 0.01, 100]) {   // a body drawn tiny while it appears, a file in centimetres
      expect(staleHeadJoint(0.958 * s, 1.478 * s, 1.512 * s)).toBe(false);
      expect(staleHeadJoint(0.962 * s, 1.694 * s, 1.555 * s)).toBe(true);
    }
    expect(staleHeadJoint(NaN, 1, 2)).toBe(false);   // unreadable: say nothing
    expect(staleHeadJoint(1, 1, 2)).toBe(false);     // no trunk to compare against
    expect(HEAD_ABOVE_NECK_MIN_SHARE).toBe(0.02);
  });

  it('findings come in a fixed order and each has plain words', () => {
    expect(rigFindings(facts())).toEqual([]);
    expect(rigFindings(facts({ missingBones: ['Neck'], joints: 52, headY: 1.4, armR: 0.49, legR: 0.85, armDropDeg: -10.4 })))
      .toEqual(['missing-bones', 'extra-joints', 'head-under-neck', 'arms-differ', 'legs-differ', 'not-t-pose']);
    for (const w of Object.values(RIG_FINDING_WORDS)) expect(w.length).toBeGreaterThan(20);
  });
});

/** quality phase 2 (2026-12-27) bakes treated copies beside each body: its cloth, face, silhouette and sculpt passes, one or more
 *  in the file's name. They move vertices and textures, never a joint, so a copy is the same body here: it is listed by its
 *  body's name, and the test below holds every copy to its body's own rest numbers. */
const bodyOf = (name: string): string => name.replace(/(?:\.(?:face|silhouette|fabric|sculpt))+$/, '');
const short = (f: string) => f.replace(/^public\/models\//, '').replace(/\.glb$/, '');

describe('rig sanity, the bodies on disk', () => {
  const files = defaultFiles().filter((f) => existsSync(f));
  const rows = files.map((f) => ({ name: short(f), m: measureGlb(f) }));
  const bodies = [...new Set(rows.map((r) => bodyOf(r.name)))];
  /** The bodies with a finding, on the body itself or on any treated copy of it. */
  const withFinding = (k: string) => [...new Set(rows.filter((r) => rigFindings(r.m).includes(k as never)).map((r) => bodyOf(r.name)))].sort();

  it('a treated copy (cloth, face, silhouette, sculpt) rests exactly as the body it was made from', () => {
    const own = new Map(rows.filter((r) => bodyOf(r.name) === r.name).map((r) => [r.name, r.m]));
    const rest = (m: RigFacts) => [m.joints, m.missingBones, ...[m.hipsY, m.neckY, m.headY, m.armL, m.armR, m.legL, m.legR].map((v) => Number(v).toFixed(3))];
    const copies = rows.filter((r) => bodyOf(r.name) !== r.name);
    for (const c of copies) {
      const body = own.get(bodyOf(c.name));
      expect(body, `${c.name}: its body is on disk`).toBeDefined();
      expect(rest(c.m), c.name).toEqual(rest(body!));
    }
    if (rows.length) expect(copies.length).toBeGreaterThan(100);
  });

  it('the audit reads the hero bodies, the kit bodies, the coach, the crowd and all 24 rivals', () => {
    expect(bodies.filter((n) => n.startsWith('rivals/'))).toHaveLength(24);
    expect(bodies.filter((n) => n.startsWith('crowd/'))).toHaveLength(5);
    for (const need of ['fel-hero', 'elijah-meshy', 'candidates/fel-kit-male', 'candidates/fel-kit-female', 'coach/fel-elijah-coach.prep2']) {
      expect(rows.some((r) => r.name === need), need).toBe(true);
    }
  });

  it('every body a mode loads is on the 22 joints, with every bone the clips move', () => {
    // the two 52-joint files are the older hero exports (elijah.glb, elijah-hero.glb); they keep all 22 bones
    expect(withFinding('missing-bones')).toEqual([]);
    expect(withFinding('extra-joints')).toEqual(['elijah', 'elijah-hero']);
  });

  it('left and right limbs match on every body except the female re-rig (2 mm between the arms)', () => {
    expect(withFinding('legs-differ')).toEqual([]);
    expect(withFinding('arms-differ')).toEqual(['fel-kit-female.mobile.rerig-v1', 'fel-kit-female.mobile.rerig-v2', 'fel-kit-female.rerig-v1', 'fel-kit-female.rerig-v2'].map((n) => `candidates/${n}`));
  });

  it('every body rests in a T-pose except the female re-rig (arms about 10 degrees above level)', () => {
    expect(withFinding('not-t-pose')).toEqual(['fel-kit-female.mobile.rerig-v1', 'fel-kit-female.mobile.rerig-v2', 'fel-kit-female.rerig-v1', 'fel-kit-female.rerig-v2'].map((n) => `candidates/${n}`));
  });

  it('THE KNOWN DEFECT, pinned: the Head joint is not above the Neck joint on ten rivals and on the female kit as it ships', () => {
    const stale = withFinding('head-under-neck');
    expect(stale.filter((n) => n.startsWith('rivals/')).map((n) => basename(n))).toEqual(['colt', 'echo', 'halo', 'kite', 'nyx', 'quill', 'sol', 'umber', 'wisp', 'yara']);
    expect(stale.filter((n) => !n.startsWith('rivals/'))).toEqual([
      'candidates/fel-hero-mpfb',
      'candidates/fel-kit-female', 'candidates/fel-kit-female.lod1', 'candidates/fel-kit-female.lod2', 'candidates/fel-kit-female.lod3',
      'candidates/fel-kit-female.mobile', 'candidates/fel-kit-female.mobile-ktx2',
    ]);
  });

  it('the accessories ask before they draw a headband off that joint, behind the switch', () => {
    const src = readFileSync('lib/babylon/core/accessories.ts', 'utf8');
    expect(src).toContain('if (!rigSafeFitOn()) return false;');
    expect(src).toContain("return staleHeadJoint(h('Hips'), h('Neck'), h('Head'));");
    expect(src.match(/if \(holdBand\) m\.isVisible = false;/g) ?? []).toHaveLength(2);   // the thin band and the wide one
  });
});
