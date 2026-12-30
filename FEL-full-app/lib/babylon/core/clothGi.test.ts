import { existsSync, readFileSync } from 'node:fs';
import { NullEngine, PBRMaterial, Mesh, Scene } from '@babylonjs/core';
import { afterEach, describe, expect, it } from 'vitest';
import { armFiles, armTargets, parseArms, shapesFor } from './clothArms';
import { unitsPerMetre } from './clothSway';
import { MODE_CAST } from './athleteRoster';
import { CLOTH_GI, CLOTH_KNIT, clothKnitOn, GI_CAST, GI_MODES, clothGiOn, giSetUrl, rivalGiUrl } from './clothTailored';
import { parseGarmentSet } from './kitGarmentSet';
import { whitenGi } from './playerIdentity';
import { SPORT_KIT_DEFAULTS, guestColours, sportKitDefault } from './sportKitDefaults';
import { setFeelOverride, setFeelSession, setFeelUser, resetFeelForTests } from '../../feel-panel/feel';

const on = () => { setFeelUser(true); setFeelSession(null); setFeelOverride('art.clothGi', 1); };
const read = (u: string) => { const b = readFileSync(`public${u}`); return parseGarmentSet(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer); };
describe('the karate gi (art.clothGi)', () => {
  afterEach(() => resetFeelForTests());
  it('ships on (the owner, 2026-12-29), and off nothing changes', () => {
    expect(CLOTH_GI).toBe(1); expect(clothGiOn('karate-vs')).toBe(true); setFeelUser(true); setFeelSession(null); setFeelOverride('art.clothGi', 0); expect(clothGiOn('karate-vs')).toBe(false);
    expect(sportKitDefault('karate-vs')).toBe(SPORT_KIT_DEFAULTS['karate-vs']); expect(guestColours('karate-vs')).toBeUndefined();
    expect(whitenGi({ meshes: [] }, { palette: {} as never }, 'karate-vs')).toBe(false);
  });
  it('on, it is the match alone: Karate Endless and every other mode stay as they are', () => {
    on(); expect([...GI_MODES]).toEqual(['karate-vs']); expect(clothGiOn('karate-vs')).toBe(true);
    expect(sportKitDefault('karate-vs')).toMatchObject({ tops: 'top_gi', shorts: 'pants_gi' }); expect(guestColours('karate-vs')!.jersey).toBe('#f1efe8');
    for (const m of ['karate', 'mixedcombat', 'duel', 'onevone', null]) { expect(clothGiOn(m)).toBe(false); if (m && m !== 'onevone') expect(sportKitDefault(m)).toBe(SPORT_KIT_DEFAULTS[m]); }
  });
  it('white where nobody picked a colour, the picked colour where somebody did', () => {
    on(); const scene = new Scene(new NullEngine()), mesh = (n: string, mat: string) => { const m = new Mesh(n, scene); m.material = new PBRMaterial(mat, scene); return m; };
    const meshes = [mesh('Kit_tops_top_gi', 'jersey.top_gi'), mesh('Kit_shorts_pants_gi', 'shorts.pants_gi')], hex = () => meshes.map((m) => (m.material as PBRMaterial).albedoColor.toHexString().toLowerCase());
    const before = hex()[1]; expect(whitenGi({ meshes }, { palette: { jersey: '#00E5FF', shorts: '#123456' } as never }, 'karate-vs')).toBe(true);
    expect(hex()[0]).not.toBe('#00e5ff'); expect(hex()[1]).toBe(before);
  });
  it('the cast is the match\'s own, and each of them has one', () => { expect([...GI_CAST].sort()).toEqual([...MODE_CAST.karate_vs].sort()); expect(rivalGiUrl('/models/rivals/ace.glb', true)).toBeNull(); expect(rivalGiUrl('/models/fel-hero.glb', true)).toBeNull(); });
  const sets = ['', '.mobile'].flatMap((t) => [...(['male', 'female'] as const).map((b) => giSetUrl(`/models/candidates/fel-kit-${b}${t}.glb`, b)!), ...[...GI_CAST].map((k) => rivalGiUrl(`/models/rivals/${k}.glb`, !!t)!)]);
  for (const u of sets) it(u.split('sets/')[1], () => {
    expect(existsSync(`public${u}`)).toBe(true); const g = read(u), phone = u.includes('.mobile'), top = g.find((q) => q.slot === 'tops')!, legs = g.find((q) => q.slot === 'shorts')!; expect(g).toHaveLength(2);
    expect(top.indices.length / 3).toBeLessThanOrEqual(phone ? 2000 : 8000); expect(legs.indices.length / 3).toBeLessThanOrEqual(phone ? 1400 : 6000);
    for (const q of g) {
      expect(q.tailored!.tris).toBe(q.indices.length / 3); expect(q.indices.reduce((a, v) => Math.max(a, v), 0)).toBeLessThan(q.positions.length / 3);
      for (let i = 0; i < q.weights.length; i += 4) expect(Math.abs(q.weights[i] + q.weights[i + 1] + q.weights[i + 2] + q.weights[i + 3] - 1)).toBeLessThan(0.02);
    }
    // the jacket's own raised shape fits it, belt and all, on every body that wears one, and the belt stays put
    const points = top.positions.length / 3, shape = shapesFor(armFiles(points, 'gi').flatMap((f) => { const b = readFileSync(`public${f}`); return parseArms(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer); }), 'gi', points)[0];
    expect(top.tailored!.gi).toBe(true); expect(shape?.n).toBe(points); expect(armTargets(shape, top.positions, top.normals, unitsPerMetre(top.positions, top.uv!, top.indices, top.tailored!.side))).not.toBeNull(); expect([...shape.offset.slice(-300)].every((v) => v === 0)).toBe(true);
    if (u.includes('rivals/')) expect(g.every((q) => q.tailored!.dyed)).toBe(true);
  });
});

describe('the knit and the folds that answer the body (art.clothKnit)', () => {
  it('ships off, and the switch turns it on', () => { expect(CLOTH_KNIT).toBe(0); expect(clothKnitOn()).toBe(false); setFeelUser(true); setFeelSession(null); setFeelOverride('art.clothKnit', 1); expect(clothKnitOn()).toBe(true); resetFeelForTests(); });
});
