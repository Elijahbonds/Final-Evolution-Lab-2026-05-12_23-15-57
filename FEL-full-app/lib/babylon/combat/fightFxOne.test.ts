// lane/fight-b: the auras and marks on one mesh (fightFxOne.ts), the set joined by surface (fightSetFold.ts) and the extras that give way
// (ParticleBudget.extrasGiveWay). Each is a drawing saving: what is on the screen must be what was.
import { afterEach, describe, expect, it, vi } from 'vitest';
const knobs = new Map<string, number>();
vi.mock('@/lib/feel-panel/feel', () => ({ feel: (id: string, def: number) => knobs.get(id) ?? def }));

import { Color3, FreeCamera, Matrix, Mesh, MeshBuilder, NullEngine, PBRMaterial, Scene, StandardMaterial, TransformNode, Vector3, VertexBuffer } from '@babylonjs/core';
import { mountFxSheet, SHEET } from './fightFxOne';
import { flatScenery, foldVenueSet, mountStillFold, recipeOf } from './fightSetFold';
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
    lift(wood); lift(plank); expect(recipeOf(wood)).toBe(recipeOf(plank)); expect(recipeOf(wood)).not.toBe(null); expect(recipeOf(lamp)).not.toBe(recipeOf(wood));   // the light rig's floor is no lamp
    const twin = piece('vs_lit2', '#ffd79a', 0), dim = piece('vs_lit3', '#ffd79a', 0); (twin.material as PBRMaterial).emissiveColor = new Color3(1, 0.8, 0.5); (dim.material as PBRMaterial).emissiveColor = new Color3(0.5, 0.4, 0.2);
    expect([recipeOf(twin) === recipeOf(lamp), recipeOf(dim) === recipeOf(lamp)]).toEqual([true, false]);
    f.drop(); expect([wood.layerMask === 0, plank.layerMask === 0]).toEqual([false, false]);
  });
  it('joins the island\'s plain pieces after two like looks, colour in the vertices; an unlit or see-through one stays', () => {
    const s = mk(), flat = (name: string, hex: string, alpha = 1): Mesh => { const m = MeshBuilder.CreateBox(name, { size: 1 }, s), t = new StandardMaterial(`${name}_m`, s); t.diffuseColor = Color3.FromHexString(hex); t.emissiveColor = t.diffuseColor.scale(0.06); t.alpha = alpha; m.material = t; return m; };
    const a = flat('br_mesa', '#ff0000'), b = flat('br_ruins', '#0000ff'), c = flat('br_field', '#00ff00', 0.5), h = mountStillFold(s, /^br_/);
    const look = (n: number): void => { for (let i = 0; i < n; i++) s.onBeforeRenderObservable.notifyObservers(s); };
    look(60); expect(h.done()).toBe(0); look(60); expect(h.done()).toBe(1);
    expect([a, b, c].map((m) => m.layerMask === 0)).toEqual([true, true, false]);
    const one = s.meshes.find((m) => m.name === 'propjoin_0') as Mesh, C = one.getVerticesData(VertexBuffer.ColorKind)!;
    expect([C[0], C[2], C[96], C[98]]).toEqual([1, 0, 0, 1]); expect((one.material as StandardMaterial).diffuseColor.toHexString()).toBe('#FFFFFF');
  });
  it('joins flat thin-instanced scenery, every copy at its place and in its light; a textured or batched (__) one is not asked', () => {
    const s = mk();
    const prop = (name: string, hex: string, xs: number[]): Mesh => { const m = MeshBuilder.CreateBox(name, { size: 1 }, s), t = new PBRMaterial(`${name}_m`, s); t.albedoColor = Color3.FromHexString(hex); t.metallic = 0; t.roughness = 0.9; m.material = t;
      const b = new Float32Array(xs.length * 16); xs.forEach((x, i) => Matrix.Translation(x, 0, 0).copyToArray(b, i * 16)); m.thinInstanceSetBuffer('matrix', b, 16, true); return m; };
    const bark = prop('tree_primitive0', '#ff0000', [0, 10]), leaf = prop('tree_primitive1', '#00ff00', [0, 10, 20]); prop('__felThin_x', '#0000ff', [5]);
    leaf.thinInstanceSetBuffer('color', new Float32Array([1, 1, 1, 1, 0.5, 0.5, 0.5, 1, 1, 1, 1, 1]), 4, true);
    const flat = flatScenery(s); expect(flat).toEqual([bark, leaf]);
    const f = foldVenueSet(s, flat), one = f.joins[0]; expect([f.joins.length, f.hidden, one.getTotalVertices()]).toEqual([1, 2, 5 * 24]);
    const P = one.getVerticesData(VertexBuffer.PositionKind)!, C = one.getVerticesData(VertexBuffer.ColorKind)!, mid = (k: number) => Array.from({ length: 24 }, (_, v) => P[(k * 24 + v) * 3]).reduce((a, b) => a + b, 0) / 24;
    expect([0, 1, 2, 3, 4].map((k) => Math.round(mid(k)))).toEqual([0, 10, 0, 10, 20]);
    expect([C[0], C[2 * 96 + 1], C[3 * 96 + 1], C[4 * 96 + 1]]).toEqual([1, 1, 0.5, 1]);
    f.show(false); expect([one.layerMask, bark.layerMask === 0]).toEqual([0, false]); f.show(true); expect([one.layerMask === 0, bark.layerMask]).toEqual([false, 0]);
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
    expect(adventurePhoneCaps(sc('mobile', 'adventure'))).toEqual({ streakCap: 10, sparkCap: 5, burstCap: 9 }); expect(adventurePhoneCaps(sc('desktop', 'adventure'))).toBe(null);
    knobs.set('perf.adventurePhoneStreaks', 0); expect(adventurePhoneCaps(sc('mobile', 'adventure'))).toBe(null);
  });
});
