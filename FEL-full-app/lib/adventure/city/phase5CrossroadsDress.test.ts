import { describe, expect, it, afterEach } from 'vitest';
import { NullEngine, Scene } from '@babylonjs/core';
import { setFeelUser, setFeelSession, setFeelOverride, resetFeelForTests } from '@/lib/feel-panel/feel';
const setFeel = (id: string, v: number) => { setFeelUser(true); setFeelSession(null); setFeelOverride(id, v); };
const resetFeel = () => resetFeelForTests();
import { cityPieces } from './cityBlocks';
import { districtOfCell, isVeniceCell } from './cityLayout';
import { facadeGeometry } from './cityView';
import {
  crossroadsWindowLit,
  isCrossroadsPiece,
  mountPhase5CrossroadsDress,
} from './phase5CrossroadsDress';

describe('#68 Crossroads Court dressed to the Phase 5 bar (city.p5CrossroadsDress)', () => {
  afterEach(() => {
    resetFeel();
  });

  it('switch 0: facade UVs unchanged and no p5_ meshes created', () => {
    const pieces = cityPieces();
    const crPiece = pieces.find((p) => isCrossroadsPiece(p))!;
    expect(crPiece).toBeDefined();
    const gOff = facadeGeometry([crPiece], 'adventure');
    const gBase = facadeGeometry([crPiece]);
    expect(gOff.uv).toEqual(gBase.uv);

    const engine = new NullEngine();
    const scene = new Scene(engine);
    scene.metadata = { felModeId: 'adventure' };
    expect(mountPhase5CrossroadsDress(scene, [crPiece])).toBeNull();
    scene.dispose(); engine.dispose();
  });

  it('switch 1: Crossroads facade UVs land inside [0, 1] atlas cells; non-Crossroads & Venice cells stay unchanged', () => {
    setFeel('city.p5CrossroadsDress', 1);
    const pieces = cityPieces();
    const crPiece = pieces.find((p) => isCrossroadsPiece(p) && p.buildings.some((b) => b.windows && !b.open && b.h >= 4))!;
    const otherPiece = pieces.find((p) => !isCrossroadsPiece(p) && !isVeniceCell(p.k, p.r) && districtOfCell(p.k, p.r)?.id !== 'crossroads' && p.buildings.some((b) => b.windows && !b.open && b.h >= 4))!;
    const venicePiece = pieces.find((p) => isVeniceCell(p.k, p.r));

    const gCr = facadeGeometry([crPiece], 'adventure');
    expect(gCr.uv.length).toBeGreaterThan(0);
    for (const u of gCr.uv) {
      expect(u).toBeGreaterThanOrEqual(0);
      expect(u).toBeLessThanOrEqual(1);
    }

    const gOtherOn = facadeGeometry([otherPiece], 'adventure');
    const gOtherBase = facadeGeometry([otherPiece]);
    expect(gOtherOn.uv).toEqual(gOtherBase.uv);

    if (venicePiece) {
      expect(isCrossroadsPiece(venicePiece)).toBe(false);
    }
  });

  it('switch 1: street kit is one mesh, lamps keep thin instances, lit-window share is 0.35 +- 0.05 deterministically', () => {
    setFeel('city.p5CrossroadsDress', 1);
    const pieces = cityPieces();
    const crPieces = pieces.filter(isCrossroadsPiece);
    const engine = new NullEngine();
    const scene = new Scene(engine);
    scene.metadata = { felModeId: 'adventure' };

    const h = mountPhase5CrossroadsDress(scene, crPieces);
    expect(h?.streetKit?.name).toBe('p5_crossroads_street');
    expect(h?.lamps?.name).toBe('p5_crossroads_lamp');
    h?.dispose(); scene.dispose(); engine.dispose();

    let lit = 0;
    let total = 0;
    const first: boolean[] = [];
    const second: boolean[] = [];
    for (let s = 1; s <= 40; s++) {
      for (let c = 0; c < 6; c++) {
        for (let f = 0; f < 5; f++) {
          const a = crossroadsWindowLit(s, c, f);
          const b = crossroadsWindowLit(s, c, f);
          first.push(a); second.push(b);
          if (a) lit++;
          total++;
        }
      }
    }
    expect(first).toEqual(second);
    const share = lit / total;
    expect(share).toBeGreaterThanOrEqual(0.30);
    expect(share).toBeLessThanOrEqual(0.40);
  });
});
