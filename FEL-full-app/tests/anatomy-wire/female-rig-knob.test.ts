// ANATOMY-WIRE-1 (anatomy plan §12.3 / §12.5 / §13.5, 2026-11-09): the knob `heroBody.femaleRig`
// ('v0' | 'rerig-v1' | 'rerig-v2'). Proven: the knob defaults to 'v0' and, at the default, every female kit URL is
// byte-for-byte the 12b817a3 one (desktop, phone, the tier swap, the player-body list); 'rerig-v1' and 'rerig-v2' name
// their re-rig files; those files ship where the code points, whole, at their recorded sizes and sha1s, with the v0
// body's exact joint names (so no clip changes); they are credited by the same entry as the v0 kit body (MakeHuman /
// MPFB2, CC0), not the CC BY-SA anatomy overlay. Pairing: canAttachFemaleOverlay fails closed unless overlay is 'v22'
// and rig is 'rerig-v2' (Gameplay ANA-GP-14); prep2 does not use this helper.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_FEMALE_RIG, FEMALE_KIT_FILES, FEMALE_RIGS, HERO_FEMALE_RIG, KIT_BODY_MOBILE_URL, KIT_BODY_URL,
  bodyUrlForTier, canAttachFemaleOverlay, femaleKitFiles, isPlayerBodyUrl, urlForHeroBody,
} from '@/lib/babylon/core/heroBody';
import { creditForPublicPath } from '@/lib/credits/credits';

const V0 = { desktop: '/models/candidates/fel-kit-female.glb', mobile: '/models/candidates/fel-kit-female.mobile.glb' };
const RERIG_V1 = { desktop: '/models/candidates/fel-kit-female.rerig-v1.glb', mobile: '/models/candidates/fel-kit-female.mobile.rerig-v1.glb' };
const RERIG_V2 = { desktop: '/models/candidates/fel-kit-female.rerig-v2.glb', mobile: '/models/candidates/fel-kit-female.mobile.rerig-v2.glb' };
/** The files as delivered (female-rerig-2026-11-09 / female-rerig-v2-2026-11-09 build/), sha1-verified by the PM. */
const SHIPPED: Record<string, { bytes: number; sha1: string }> = {
  [RERIG_V1.desktop]: { bytes: 3_190_532, sha1: '63f9c0d10bfe61dc8567ee8367a6cb947e98251c' },
  [RERIG_V1.mobile]: { bytes: 2_216_280, sha1: 'c529d37b74fffb2814ab3db1b2942b12b748c5e6' },
  [RERIG_V2.desktop]: { bytes: 3_190_744, sha1: '1cbf69598cf66a42a1fb21162f433086fda395eb' },
  [RERIG_V2.mobile]: { bytes: 2_216_492, sha1: '663993b72e4ce37cfad1172e70d11f6d2af37969' },
};
const file = (url: string) => join(process.cwd(), 'public', url);
function gltfOf(url: string) {
  const b = readFileSync(file(url));
  const len = b.readUInt32LE(12);
  return { b, j: JSON.parse(b.toString('utf8', 20, 20 + len)) as { skins: { joints: number[] }[]; nodes: { name?: string }[] } };
}
const jointNames = (url: string) => { const { j } = gltfOf(url); return j.skins[0].joints.map((i) => j.nodes[i].name); };

describe('heroBody.femaleRig: off by default, and the default is the shipped body', () => {
  it("the knob defaults to 'v0'", () => {
    expect(FEMALE_RIGS).toEqual(['v0', 'rerig-v1', 'rerig-v2']);
    expect(DEFAULT_FEMALE_RIG).toBe('v0');
    expect(HERO_FEMALE_RIG).toBe('v0');
    expect(femaleKitFiles()).toEqual(V0);
  });

  it('at the default every URL is the 12b817a3 one (desktop, phone, tier swap, player-body list)', () => {
    expect(KIT_BODY_URL).toEqual({ male: '/models/candidates/fel-kit-male.glb', female: V0.desktop });
    expect(KIT_BODY_MOBILE_URL).toEqual({ male: '/models/candidates/fel-kit-male.mobile.glb', female: V0.mobile });
    expect(urlForHeroBody('kit-female')).toBe(V0.desktop);
    expect(bodyUrlForTier(V0.desktop, 'mobile')).toBe(V0.mobile);
    expect(bodyUrlForTier(V0.desktop, 'desktop')).toBe(V0.desktop);
    expect(isPlayerBodyUrl(V0.desktop) && isPlayerBodyUrl(V0.mobile)).toBe(true);
    // re-rig files are not live until the knob flips
    expect(isPlayerBodyUrl(RERIG_V1.desktop) || isPlayerBodyUrl(RERIG_V1.mobile)).toBe(false);
    expect(isPlayerBodyUrl(RERIG_V2.desktop) || isPlayerBodyUrl(RERIG_V2.mobile)).toBe(false);
  });

  it("'rerig-v1' names the two re-rig files (desktop and phone)", () => {
    expect(femaleKitFiles('rerig-v1')).toEqual(RERIG_V1);
    expect(FEMALE_KIT_FILES['rerig-v1']).toEqual(RERIG_V1);
    expect(femaleKitFiles('v0')).toEqual(V0);
  });

  it("'rerig-v2' names the two re-rig-v2 files (desktop and phone)", () => {
    expect(femaleKitFiles('rerig-v2')).toEqual(RERIG_V2);
    expect(FEMALE_KIT_FILES['rerig-v2']).toEqual(RERIG_V2);
    expect(femaleKitFiles('v0')).toEqual(V0);
  });
});

describe('the re-rig files ship where the code points', () => {
  for (const url of [RERIG_V1.desktop, RERIG_V1.mobile, RERIG_V2.desktop, RERIG_V2.mobile]) {
    it(`${url}: exists, ${SHIPPED[url].bytes} bytes, the delivered sha1, a whole glTF 2.0 binary`, () => {
      expect(existsSync(file(url))).toBe(true);
      expect(statSync(file(url)).size).toBe(SHIPPED[url].bytes);
      const { b } = gltfOf(url);
      expect(createHash('sha1').update(b).digest('hex')).toBe(SHIPPED[url].sha1);   // never resaved
      expect(b.toString('latin1', 0, 4)).toBe('glTF');
      expect(b.readUInt32LE(4)).toBe(2);
      expect(b.readUInt32LE(8)).toBe(b.length);
    });
  }

  it("each re-rig keeps the v0 body's joints, name for name and in order (clips need no edits)", () => {
    expect(jointNames(RERIG_V1.desktop)).toEqual(jointNames(V0.desktop));
    expect(jointNames(RERIG_V1.mobile)).toEqual(jointNames(V0.mobile));
    expect(jointNames(RERIG_V2.desktop)).toEqual(jointNames(V0.desktop));
    expect(jointNames(RERIG_V2.mobile)).toEqual(jointNames(V0.mobile));
    expect(jointNames(RERIG_V1.desktop)).toHaveLength(22);
    expect(jointNames(RERIG_V2.desktop)).toHaveLength(22);
  });

  it('they are credited like the v0 kit body (MakeHuman / MPFB2, CC0), not as anatomy-overlay material', () => {
    for (const url of [RERIG_V1.desktop, RERIG_V1.mobile, RERIG_V2.desktop, RERIG_V2.mobile, V0.desktop]) {
      const c = creditForPublicPath(url.slice(1));
      expect(c?.id, url).toBe('makehuman');
      expect(c?.licence).toBe('CC0');
    }
  });
});

describe('canAttachFemaleOverlay: fail-closed pairing (Gameplay ANA-GP-14)', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it("returns true only for overlay 'v22' when rig is 'rerig-v2'", () => {
    expect(canAttachFemaleOverlay('v22', 'rerig-v2')).toBe(true);
  });

  it("returns false without warning when overlay is 'off'", () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(canAttachFemaleOverlay('off', 'v0')).toBe(false);
    expect(canAttachFemaleOverlay('off', 'rerig-v1')).toBe(false);
    expect(canAttachFemaleOverlay('off', 'rerig-v2')).toBe(false);
    expect(warn).not.toHaveBeenCalled();
  });

  it("warns and returns false for 'v22' on any rig other than 'rerig-v2'", () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(canAttachFemaleOverlay('v22', 'v0')).toBe(false);
    expect(canAttachFemaleOverlay('v22', 'rerig-v1')).toBe(false);
    expect(warn).toHaveBeenCalledTimes(2);
    expect(warn.mock.calls[0][0]).toMatch(/refusing female overlay 'v22'.*femaleRig='v0'.*rerig-v2/);
    expect(warn.mock.calls[1][0]).toMatch(/refusing female overlay 'v22'.*femaleRig='rerig-v1'.*rerig-v2/);
  });

  it("warns and returns false for 'v21' on every rig (female v2.2 is the paired build)", () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(canAttachFemaleOverlay('v21', 'v0')).toBe(false);
    expect(canAttachFemaleOverlay('v21', 'rerig-v1')).toBe(false);
    expect(canAttachFemaleOverlay('v21', 'rerig-v2')).toBe(false);
    expect(warn).toHaveBeenCalledTimes(3);
  });
});
