// lane/fight-b: the auras and marks on one mesh (fightFxOne.ts), the set joined by surface (fightSetFold.ts) and the extras that give way
// (ParticleBudget.extrasGiveWay). Each is a drawing saving: what is on the screen must be what was.
import { afterEach, describe, expect, it, vi } from 'vitest';
const knobs = new Map<string, number>();
vi.mock('@/lib/feel-panel/feel', () => ({ feel: (id: string, def: number) => knobs.get(id) ?? def }));

import { Color3, FreeCamera, Mesh, MeshBuilder, NullEngine, PBRMaterial, Scene, StandardMaterial, TransformNode, Vector3, VertexBuffer } from '@babylonjs/core';
import { mountFxSheet, SHEET } from './fightFxOne';
import { foldVenueSet, recipeOf } from './fightSetFold';
import { adventurePhoneCaps } from './fightPhone';
import { burstFloor, extrasGiveWay, HORDE_TIGHT_MOTES, phoneSteadyCap } from '../visual/ParticleBudget';

let scene: Scene | null = null;
afterEach(() => { scene?.dispose(); scene = null; knobs.clear(); });
const mk = (): Scene => { const s = scene = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 1, -5), s); return s; };

describe('the sheet', () => {
  it('copies each lit piece where it stands, in its own tint and strength; an unlit one is folded away; all unlit draws nothing', () => {
    const s = mk(), root = new TransformNode('r', s); root.position.set(2, 0, 1);
    const piece = (hex: string, alpha: number) => { const mesh = MeshBuilder.CreateGround('p', { width: 1, height: 1 }, s), mat = new StandardMaterial('m', s); mat.emissiveColor = Color3.FromHexString(hex); mat.alpha = alpha; mesh.material = mat; mesh.parent = root; mesh.setEnabled(false); return { mesh, mat, rect: SHEET.pool }; };
    const a = piece('#ff0000', 0.5), b = piece('#00ff00', 1), sheet = mountFxSheet(s, 'sheet', [a, b], new StandardMaterial('sm', s), () => {});
    const one = sheet.meshes[0]; sheet.tick();
    expect([one.isEnabled(), a.mesh.isVisible, b.mesh.isVisible]).toEqual([false, false, false]);
    a.mesh.setEnabled(true); a.mesh.scaling.setAll(2); sheet.tick();
    expect(one.isEnabled()).toBe(true);
    const P = one.getVerticesData(VertexBuffer.PositionKind)!, C = one.getVerticesData(VertexBuffer.ColorKind)!, xs = [0, 1, 2, 3].map((v) => P[v * 3]);
    expect([Math.min(...xs), Math.max(...xs)]).toEqual([1, 3]);
    expect(Array.from(C.slice(0, 4))).toEqual([1, 0, 0, 0.5]); expect(Array.from(C.slice(16))).toEqual(Array(16).fill(0));
    a.mesh.setEnabled(false); sheet.tick(); expect(one.isEnabled()).toBe(false);
  });
});

describe('the set fold', () => {
  it('joins pieces alike but for colour, colours in the vertices; leaves an unlike one; hides, never disables; gives them back', () => {
    const s = mk();
    const piece = (name: string, hex: string, metal: number): Mesh => { const m = MeshBuilder.CreateBox(name, { size: 1 }, s), t = new PBRMaterial(`${name}_m`, s); t.albedoColor = Color3.FromHexString(hex); t.metallic = metal; t.roughness = 0.82; m.material = t; return m; };
    const wood = piece('vs_wood', '#ff0000', 0), plank = piece('vs_plank', '#0000ff', 0), steel = piece('vs_steel', '#888888', 0.35), other = piece('tree', '#00ff00', 0);
    expect(recipeOf(wood)).toBe(recipeOf(plank)); expect(recipeOf(wood)).not.toBe(recipeOf(steel));
    const f = foldVenueSet(s);
    expect([f.joins.length, f.hidden]).toEqual([1, 2]);
    expect([wood, plank, steel, other].map((m) => m.layerMask === 0)).toEqual([true, true, false, false]);
    expect(wood.isEnabled()).toBe(true);
    const c = f.joins[0].getVerticesData(VertexBuffer.ColorKind)!; expect([c[0], c[2], c[24 * 4], c[24 * 4 + 2]]).toEqual([1, 0, 0, 1]);
    const lift = (m: Mesh): void => { const t = m.material as PBRMaterial; t.emissiveColor = t.albedoColor.scale(0.06); }, lamp = piece('vs_lit', '#ffd79a', 0); (lamp.material as PBRMaterial).emissiveColor = new Color3(1, 0.8, 0.5);
    lift(wood); lift(plank); expect(recipeOf(wood)).toBe(recipeOf(plank)); expect(recipeOf(wood)).not.toBe(null); expect(recipeOf(lamp)).toBe(null);   // the light rig's floor is no lamp
    f.drop(); expect([wood.layerMask === 0, plank.layerMask === 0]).toEqual([false, false]);
  });
});

describe('the extras give way, and the yard streaks', () => {
  const sc = (felTier: string, felModeId: string) => ({ metadata: { felTier, felModeId } });
  it('phone only, the listed modes only, behind the knob', () => {
    knobs.set('perf.fightPhoneTight', 1);
    expect([extrasGiveWay(sc('mobile', 'karate-vs')), extrasGiveWay(sc('desktop', 'karate-vs')), extrasGiveWay(sc('mobile', 'duel'))]).toEqual([true, false, false]);
    expect([burstFloor(sc('mobile', 'karate-vs')), burstFloor(sc('desktop', 'karate-vs'))]).toEqual([0, 4]);
    knobs.set('perf.fightPhoneTight', 0); expect(burstFloor(sc('mobile', 'karate-vs'))).toBe(2);
  });
  it('the horde motes are few on a phone only with the knob on; the other modes keep theirs', () => {
    knobs.set('perf.fightPhoneTight', 0);
    expect([phoneSteadyCap(sc('mobile', 'karate'), 'motes', 40), phoneSteadyCap(sc('desktop', 'karate'), 'motes', 40)]).toEqual([40, 40]);
    knobs.set('perf.fightPhoneTight', 1);
    expect([phoneSteadyCap(sc('mobile', 'karate'), 'motes', 40), phoneSteadyCap(sc('desktop', 'karate'), 'motes', 40), phoneSteadyCap(sc('mobile', 'karate-vs'), 'motes', 40)]).toEqual([HORDE_TIGHT_MOTES, 40, 0]);
  });
  it('the yard caps: null on a desktop or at 0', () => {
    knobs.set('perf.adventurePhoneStreaks', 1);
    expect(adventurePhoneCaps(sc('mobile', 'adventure'))).toEqual({ streakCap: 14, sparkCap: 8 }); expect(adventurePhoneCaps(sc('desktop', 'adventure'))).toBe(null);
    knobs.set('perf.adventurePhoneStreaks', 0); expect(adventurePhoneCaps(sc('mobile', 'adventure'))).toBe(null);
  });
});
