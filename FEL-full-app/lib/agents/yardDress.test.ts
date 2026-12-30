// THE YARD, DRESSED (lane/hub-yard): the plan is sound, blocks nobody, and off means the yard as it was.
import { describe, expect, it, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { FreeCamera, MeshBuilder, NullEngine, Scene, Vector3 } from '@babylonjs/core';
import { resetFeelForTests } from '@/lib/feel-panel/feel';
import { FEEL_KNOB_BY_ID, FEEL_KNOBS } from '@/lib/feel-panel/knobs';
import { natureGeo } from '@/lib/babylon/visual/nature';
import { streetGeo } from '@/lib/babylon/visual/street';
import { mountYardDress, yardDressedOn } from '@/lib/babylon/agents/yardDressView';
import { ART_YARD_DRESSED, DRESS_RECT, GATE_CLEAR_M, dressedPreview, yardDressLayout } from './yardDress';
import { FLEET } from './fleet';
import { HUB_MAX_X, PATH_HALF_W, PATH_JOIN_M, PATH_Z, RANK_STEP_Z, RANK_WIDTH, RANK_X0, RANK_Z0, STATION_STEP_X, YARD, layOutStations, yardEntry, yardGate } from './yardLayout';

const sceneOf = (): Scene => { const s = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(180, 2, -30), s); return s; };
beforeEach(() => resetFeelForTests());
const L = yardDressLayout();
const solid = [...L.nature.filter((p) => p.kind !== 'grass' && p.kind !== 'flowers').map((p) => ({ kind: p.kind as string, x: p.x, z: p.z, r: Math.min(1.2, natureGeo(p.kind, 'near').trunkR * (p.scale ?? 1) + 0.3) })), ...L.street.map((p) => ({ kind: p.kind as string, x: p.x, z: p.z, r: Math.min(1.9, streetGeo(p.kind, 'near').halfWidth) }))];

describe('the switch', () => {
  it('ships off; off builds nothing and leaves the yard floor alone', () => {
    expect(ART_YARD_DRESSED).toBe(0); expect(yardDressedOn()).toBe(false);
    const s = sceneOf(), floor = MeshBuilder.CreateGround('__agent_yard_floor', { width: 2, height: 2 }, s), before = [s.meshes.length, s.materials.length, s.textures.length];
    expect(mountYardDress(s)).toBeNull(); expect(floor.isEnabled()).toBe(true); expect([s.meshes.length, s.materials.length, s.textures.length]).toEqual(before);
  });
  it('one switch in Art · models, its constant in its file', () => {
    const k = FEEL_KNOB_BY_ID.get('art.yardDressed')!; expect([k.def, k.min, k.max, k.step, k.group]).toEqual([0, 0, 1, 1, 'Art · models']); expect(k.label).not.toMatch(/'/);
    expect(k.source).toBe('lib/agents/yardDress.ts ART_YARD_DRESSED'); expect(FEEL_KNOBS.filter((x) => x.id === 'art.yardDressed').length).toBe(1);
  });
  it('the stage mounts it once, re-hides the floor when the yard rebuilds, and takes it down', () => {
    const st = readFileSync('app/owner/agent-yard/stage.tsx', 'utf8');
    expect(st).toContain('dress.current = mountYardDress(h.scene, { force: dressedPreview(window.location.search) });');
    expect(dressedPreview('?dressed=1')).toBe(true); expect(dressedPreview('')).toBe(false); expect(dressedPreview('?dressed=0')).toBe(false); expect(dressedPreview('?dressed=true')).toBe(false); expect(dressedPreview('?x=1&dressed=1')).toBe(true); expect(st).toContain('dress.current?.hideOldFloor();'); expect(st).toContain('dress.current?.dispose();');
  });
});

describe('the plan', () => {
  it('the same every time, and inside the ground it lays', () => {
    expect(yardDressLayout()).toEqual({ ...L, surfaceAt: expect.any(Function) });
    for (const p of [...L.nature, ...L.street]) { expect(p.x, p.kind).toBeGreaterThan(DRESS_RECT.x0); expect(p.x, p.kind).toBeLessThan(DRESS_RECT.x0 + DRESS_RECT.width); expect(p.z, p.kind).toBeGreaterThan(DRESS_RECT.z0); expect(p.z, p.kind).toBeLessThan(DRESS_RECT.z0 + DRESS_RECT.depth); }
    expect(DRESS_RECT.x0).toBe(HUB_MAX_X - PATH_JOIN_M);
  });
  it('paving under the ranks and the path, green outside, and the shares always add to one', () => {
    expect(L.surfaceAt(RANK_X0 + 3, RANK_Z0 - 20).paving).toBeCloseTo(1, 5); expect(L.surfaceAt(YARD.minX - 6, PATH_Z).paving).toBeCloseTo(1, 5); expect(L.surfaceAt(YARD.maxX + 5, -60).paving).toBe(0);
    expect(L.surfaceAt(YARD.maxX + 5, -60).grass! + L.surfaceAt(YARD.maxX + 5, -60).dirt!).toBeCloseTo(1, 5);
    for (let x = DRESS_RECT.x0; x <= DRESS_RECT.x0 + DRESS_RECT.width; x += 3.7) for (let z = DRESS_RECT.z0; z <= DRESS_RECT.z0 + DRESS_RECT.depth; z += 4.1) {
      const m = L.surfaceAt(x, z), sum = (m.paving ?? 0) + (m.sand ?? 0) + (m.dirt ?? 0) + (m.grass ?? 0); expect(sum).toBeCloseTo(1, 5);
      for (const v of Object.values(m)) { expect(v).toBeGreaterThanOrEqual(-1e-9); expect(v).toBeLessThanOrEqual(1 + 1e-9); }
    }
  });
  it('no tree, bush or stone stands inside the yard or on the path; grass grows only on green', () => {
    for (const p of L.nature) {
      const inYard = p.x > YARD.minX && p.x < YARD.maxX && p.z > YARD.minZ && p.z < YARD.maxZ, onPath = p.x <= YARD.minX && Math.abs(p.z - PATH_Z) < PATH_HALF_W;
      expect(inYard || onPath, `${p.kind} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`).toBe(false);
      if (p.kind === 'grass' || p.kind === 'flowers') expect(L.surfaceAt(p.x, p.z).grass).toBeGreaterThan(0.45);
    }
  });
  it('nothing solid stands on a station, however full the ranks are', () => {
    const full = layOutStations([...FLEET.map((a) => ({ id: a.id, name: a.name, post: a.post })), ...Array.from({ length: 8 }, (_, i) => ({ id: `lane${i}`, name: `lane ${i}`, post: 'lane' as never }))]);
    expect(full.length).toBeGreaterThanOrEqual(27);
    for (const st of full) for (const o of solid) expect(Math.hypot(o.x - st.at[0], o.z - st.at[1]) - o.r, `${o.kind} by ${st.id}`).toBeGreaterThan(2.2);
    // and the whole block the ranks can ever fill is clear of furniture
    for (const o of solid) { const inBlock = o.x > RANK_X0 - 2.5 && o.x < RANK_X0 + (RANK_WIDTH - 1) * STATION_STEP_X + 2.5 && o.z < RANK_Z0 + 3 && o.z > YARD.minZ + 2; expect(inBlock, `${o.kind} at ${o.x.toFixed(1)}, ${o.z.toFixed(1)}`).toBe(false); }
    expect(RANK_STEP_Z).toBeGreaterThan(4);
  });
  it('the way in is clear: the gate, the path down its middle, where the walker is put', () => {
    const e = yardEntry().pos, g = yardGate().pos;
    for (const o of solid) {
      expect(Math.hypot(o.x - e.x, o.z - e.z) - o.r, `${o.kind} by the entry`).toBeGreaterThan(1.5); expect(Math.hypot(o.x - g.x, o.z - g.z) - o.r, `${o.kind} by the gate`).toBeGreaterThan(1.5);
      if (o.x < YARD.minX + 2 && o.x > DRESS_RECT.x0) expect(Math.abs(o.z - PATH_Z) + 1e-9 >= GATE_CLEAR_M || false, `${o.kind} at ${o.x.toFixed(1)}, ${o.z.toFixed(1)} in the way`).toBe(true);
    }
    expect(GATE_CLEAR_M).toBeGreaterThanOrEqual(3);
  });
  it('it is a real planting and a furnished yard, within what a phone carries', () => {
    const n = (k: string): number => [...L.nature, ...L.street].filter((p) => p.kind === k).length;
    expect(n('palmTall')).toBeGreaterThanOrEqual(14); expect(n('cypress')).toBeGreaterThanOrEqual(7); expect(n('bloomTree')).toBe(2); expect(n('lamp')).toBeGreaterThanOrEqual(8); expect(n('bench')).toBeGreaterThanOrEqual(5); expect(n('bollard')).toBe(4); expect(n('busStop')).toBe(1);
    expect(L.nature.filter((p) => p.kind === 'grass' || p.kind === 'flowers').length).toBeLessThan(2600); expect(solid.length).toBeLessThan(220);
  });
});

describe('in a scene', () => {
  it('hides the three flat rectangles, draws in a handful of draws, and gives everything back', () => {
    const s = sceneOf(), floors = ['floor', 'apron', 'path'].map((n) => MeshBuilder.CreateGround(`__agent_yard_${n}`, { width: 2, height: 2 }, s)), other = MeshBuilder.CreateGround('__agent_desk', { width: 1, height: 1 }, s);
    void s.defaultMaterial;   // the scene makes this one itself the first time anything asks
    const before = [s.meshes.length, s.materials.length, s.textures.length, s.transformNodes.length], v = mountYardDress(s, { force: true, tier: 'mobile' })!;
    expect(floors.every((f) => !f.isEnabled())).toBe(true); expect(other.isEnabled()).toBe(true);
    const st = v.stats(); expect(st.draws).toBeLessThanOrEqual(36); expect(st.triangles).toBeLessThan(90000);
    floors[0].setEnabled(true); expect(v.hideOldFloor()).toBe(1); expect(floors[0].isEnabled()).toBe(false);
    v.dispose(); expect(floors.every((f) => f.isEnabled())).toBe(true); expect([s.meshes.length, s.materials.length, s.textures.length, s.transformNodes.length]).toEqual(before);
  });
});
