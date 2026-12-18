// 2026-12-17: the built scenery stands clear of play, of the camera and of the kit props; every picked place keeps its field clear.
import { afterEach, describe, expect, it } from 'vitest';
import { FreeCamera, NullEngine, Scene, Vector3 } from '@babylonjs/core';
import { STRUCTURE_R, VENUE_STRUCTURES, structureKeys, type StructureKind, type StructureSpot } from './venueStructures';
import { mountStructures } from './venueStructureBuild';
import { VENUE_PROP_SETS } from './venuePropSets';
import { COMBAT_ARENAS } from '../combat/arenas';
import { PLACE_LOOKS } from '../nexus/placeLooks';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';

const reach = (s: StructureSpot): number => STRUCTURE_R[s.kind] * s.k;
/** A thin piece turned along the line it stands on reaches only its own depth toward play. */
const THIN = /^(catchnet|meshfence|hallwall|adboard|wallbars|truss|screen|neon|scoreboard|bamboo|bench)$/;
/** Field of play plus the ground a trailing camera stands on: x half-width, z range. */
const CLEAR: Record<string, { hx: number; z: [number, number] }> = {
  'night-rooftop': { hx: 12, z: [-14, 24] }, 'canopy-court': { hx: 12, z: [-14, 24] }, 'loc:blossom': { hx: 12, z: [-14, 24] },
  'venice-court': { hx: 10, z: [-24, 24] }, 'look:court_carnival:home': { hx: 11, z: [-15, 22] }, gym: { hx: 11, z: [-13, 20] },
  'look:dance:home': { hx: 11, z: [-13, 13] }, 'look:dance:neon-club': { hx: 11, z: [-13, 13] },
  'look:brain_brawl:arcade-night': { hx: 12, z: [-9, 20] }, 'look:brain_brawl:studio-day': { hx: 12, z: [-9, 20] },
  gridiron: { hx: 23, z: [-12, 43] }, 'look:football_rush:dome-night': { hx: 23, z: [-12, 43] }, 'beach-bowl': { hx: 22, z: [-12, 42] },
  'look:penalty:home': { hx: 20, z: [-30, 12.5] }, 'look:penalty:street-cage': { hx: 20, z: [-30, 12.5] }, 'beach-pitch': { hx: 20, z: [-30, 12.5] },
  links: { hx: 14, z: [-34, 42] }, 'look:golf_loop:desert': { hx: 14, z: [-34, 42] }, 'beach-court': { hx: 13, z: [-13, 19] },
  skatepark: { hx: 35.5, z: [-35.5, 35.5] }, slope: { hx: 17, z: [0, 600] }, 'bigair-run': { hx: 8, z: [-160, 20] }, 'surf-break': { hx: 78, z: [-60, 118] },
};
const gap = (s: StructureSpot, c: { hx: number; z: [number, number] }): number => Math.max(Math.abs(s.x) - c.hx, c.z[0] - s.z, s.z - c.z[1]);
afterEach(() => resetFeelForTests());

describe('built scenery keeps out of the way', () => {
  it('every set says where its play is, and nothing reaches into it', () => {
    const bad: string[] = [];
    for (const [key, spots] of Object.entries(VENUE_STRUCTURES)) {
      if (key.startsWith('arena:') || key === 'dojo' || key === 'ballpark' || key.startsWith('look:derby:')) continue;   // checked below
      const c = CLEAR[key]; expect(c, `clear ground for ${key}`).toBeTruthy();
      for (const s of spots) if (gap(s, c) < (THIN.test(s.kind) ? 0.8 : reach(s))) bad.push(`${key}: ${s.kind} at ${s.x},${s.z} gap ${gap(s, c).toFixed(1)}`);
    }
    expect(bad).toEqual([]);
  });
  it("a fight arena's stand past the floor its camera uses", () => {
    const bad: string[] = [];
    for (const a of COMBAT_ARENAS) for (const s of structureKeys({ propSet: a.look.propSet, arenaId: a.id }).flatMap((k) => VENUE_STRUCTURES[k])) {
      const out = Math.max(Math.abs(s.x), Math.abs(s.z)) - a.look.floorHalf;
      if (out < 0.5) bad.push(`${a.id}: ${s.kind} at ${s.x},${s.z} is ${out.toFixed(1)} past the floor`);
    }
    expect(bad).toEqual([]);
    for (const id of ['cage', 'foundry', 'pit', 'rooftop']) expect(structureKeys({ propSet: null, arenaId: id }), id).toEqual([`arena:${id}`]);
  });
  it("a ballpark's stand outside the foul lines or past the fence", () => {
    for (const key of ['ballpark', 'look:derby:sandlot', 'look:derby:night-dome']) for (const s of VENUE_STRUCTURES[key]) {
      expect(s.z > 0 && Math.abs(s.x) <= s.z && s.z < 41, `${key}: ${s.kind} at ${s.x},${s.z} in fair ground`).toBe(false);
      expect(Math.hypot(s.x, s.z), `${key}: ${s.kind}`).toBeGreaterThan(17);   // the plate, its backstop, the camera behind it
    }
  });
  it('no two pieces, and no piece and a kit prop, share a spot', () => {
    const bad: string[] = [];
    for (const [key, spots] of Object.entries(VENUE_STRUCTURES)) spots.forEach((a, i) => {
      for (const b of spots.slice(i + 1)) if (Math.hypot(a.x - b.x, a.z - b.z) < Math.min(reach(a), reach(b)) * 0.9) bad.push(`${key}: ${a.kind} ${a.x},${a.z} / ${b.kind} ${b.x},${b.z}`);
      for (const p of VENUE_PROP_SETS[key] ?? []) if (Math.hypot(a.x - p.at[0], a.z - p.at[2]) < 0.9) bad.push(`${key}: ${a.kind} ${a.x},${a.z} / ${p.model}`);
    });
    expect(bad).toEqual([]);
  });
});

describe('a picked place keeps its own field clear', () => {
  // The Beach Bowl and the Beach Pitch wore the volleyball set: palms, tents and a fence line stood in the field.
  const FIELD: Record<string, { hx: number; z: [number, number] }> = {
    football: { hx: 21, z: [-2, 41] }, penalty: { hx: 12, z: [-12, 12] }, tennis: { hx: 7, z: [-16, 16] }, tiebreak: { hx: 7, z: [-16, 16] },
    volleyball: { hx: 7.5, z: [-12, 12] }, carnival: { hx: 8, z: [-13, 13] }, dance: { hx: 7, z: [-7, 7] },
  };
  it("no prop of a look's set stands in that mode's play", () => {
    const bad: string[] = [];
    for (const [mode, f] of Object.entries(FIELD)) for (const l of PLACE_LOOKS[mode]) for (const p of l.propSet ? VENUE_PROP_SETS[l.propSet] ?? [] : []) {
      if (Math.abs(p.at[0]) < f.hx && p.at[2] > f.z[0] && p.at[2] < f.z[1]) bad.push(`${mode}/${l.id}: ${p.model} at ${p.at[0]},${p.at[2]}`);
    }
    expect(bad).toEqual([]);
  });
});

describe('the builder', () => {
  const stage = (tier?: string): Scene => {
    const s = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 3, 9), s);
    if (tier) s.metadata = { felTier: tier };
    return s;
  };
  it('every kind is used somewhere', () => {
    const used = new Set(Object.values(VENUE_STRUCTURES).flat().map((s) => s.kind));
    expect((Object.keys(STRUCTURE_R) as StructureKind[]).filter((k) => !used.has(k))).toEqual([]);
  });
  it('builds each venue in a handful of draws, nothing pickable, all gone on dispose', () => {
    const report: string[] = [];
    for (const key of Object.keys(VENUE_STRUCTURES)) {
      const sc = stage(); void sc.defaultMaterial;   // the scene makes its own on first use: not the builder's to dispose
      const meshes = sc.meshes.length, mats = sc.materials.length;
      const h = mountStructures(sc, [key])!;
      const tris = sc.meshes.reduce((n, m) => n + m.getTotalIndices() / 3, 0);
      report.push(`${key} ${h.pieces}p ${h.draws}d ${tris}t`);
      expect(h.pieces, key).toBe(VENUE_STRUCTURES[key].length);
      expect(h.draws, key).toBeLessThanOrEqual(32);
      expect(tris, `${key} triangles`).toBeLessThan(60000);
      for (const m of sc.meshes) {
        expect(m.isPickable, `${key} ${m.name}`).toBe(false);
        const b = m.getBoundingInfo().boundingBox;
        expect(Number.isFinite(b.maximumWorld.y) && b.minimumWorld.y > -3, `${key} ${m.name} ${b.minimumWorld.y}`).toBe(true);
      }
      h.dispose();
      expect(sc.meshes.length, key).toBe(meshes); expect(sc.materials.length, key).toBe(mats);
      sc.dispose();
    }
    console.info(report.join(' | '));
  });
  it('a phone skips the far pieces, and the knob takes them all away', () => {
    expect(mountStructures(stage('mobile'), ['night-rooftop'])!.pieces).toBeLessThan(VENUE_STRUCTURES['night-rooftop'].length);
    setFeelUser(true); setFeelSession(null); setFeelOverride('venue.structuresV1', 0);
    expect(mountStructures(stage(), ['night-rooftop'])).toBeNull();
  });
});
