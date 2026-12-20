// lane/city-finish: the far mesh's hidden faces (cityFarTrim) — only faces inside another grounded, untapered box go; the far mesh
// with the trim is the same boxes with fewer quads; the knob's 0 is every face (the before).
import { describe, expect, it } from 'vitest';
import { FACE, hiddenBoxFaces, type FarBox } from './cityFarTrim';
import { farGeometry } from './cityView';
import { DOORS_OFF, type DoorsOn } from './cityDoors';
import { CITY_ARTS, CITY_CARDS, CITY_DARK_ARCHES, CITY_DOORS_HOOPS, CITY_DOORS_STORY, CITY_PROMOS, CITY_SERVICES } from './cityUi';

const wall: FarBox = { minX: 0, maxX: 10, minZ: 0, maxZ: 10, h: 8 };

describe('the far mesh\'s hidden faces (city.farTrim)', () => {
  it('a door post set against a wall loses the face inside the wall, nothing else', () => {
    const post: FarBox = { minX: 2, maxX: 3, minZ: -0.5, maxZ: 0, h: 4 };   // in front of the wall's north face, touching it
    const [w, p] = hiddenBoxFaces([wall, post]);
    expect(w).toBe(0);
    expect(p).toBe(FACE.s);
  });

  it('a box inside another loses every face but a roof level with it; coplanar faces looking the same way both stay', () => {
    const inner: FarBox = { minX: 2, maxX: 4, minZ: 2, maxZ: 4, h: 5 };
    expect(hiddenBoxFaces([wall, inner])[1]).toBe(FACE.top | FACE.n | FACE.e | FACE.s | FACE.w);
    const flush: FarBox = { minX: 0, maxX: 4, minZ: 0, maxZ: 4, h: 8 };   // its north and west walls on the wall's own, its roof level
    expect(hiddenBoxFaces([wall, flush])[1]).toBe(FACE.e | FACE.s);
    const twin = { ...wall };
    expect(hiddenBoxFaces([wall, twin])).toEqual([0, 0]);
  });

  it('only a grounded, untapered box hides a face (a lintel\'s open bottom, a hill\'s slope do not); a tapered box keeps all five', () => {
    const lintel: FarBox = { minX: 0, maxX: 10, minZ: 0, maxZ: 10, h: 8, y0: 3 };
    const post: FarBox = { minX: 2, maxX: 3, minZ: 2, maxZ: 3, h: 6, y0: 4 };
    expect(hiddenBoxFaces([lintel, post])[1]).toBe(0);
    expect(hiddenBoxFaces([{ ...wall, taper: 0.55 }, { minX: 2, maxX: 3, minZ: 2, maxZ: 3, h: 4 }])[1]).toBe(0);
    expect(hiddenBoxFaces([wall, { minX: 2, maxX: 3, minZ: 2, maxZ: 3, h: 4, taper: 0.45 }])[1]).toBe(0);
    // a face only partly inside stays
    expect(hiddenBoxFaces([wall, { minX: 9, maxX: 11, minZ: 2, maxZ: 3, h: 4 }])[1]).toBe(FACE.w);
  });

  it('the far mesh: trimmed is the same boxes with fewer quads (never more), and C1 loses none', () => {
    const shipped: DoorsOn = {
      hoops: CITY_DOORS_HOOPS === 1, story: CITY_DOORS_STORY === 1, dark: CITY_DARK_ARCHES === 1, drained: true, services: CITY_SERVICES === 1,
      cards: Number(CITY_CARDS) === 1, nexus: true, promos: Number(CITY_PROMOS) === 1, arts: Number(CITY_ARTS) === 1,
    };
    const on = farGeometry(shipped, true), off = farGeometry(shipped, false);
    expect(on.idx.length).toBeLessThan(off.idx.length);
    expect(on.idx.length % 6).toBe(0);
    expect(on.pos.length / 12).toBe(on.idx.length / 6);   // four corners a quad: no corner left without its quad
    expect(farGeometry(DOORS_OFF, true).idx.length).toBe(farGeometry(DOORS_OFF, false).idx.length);
  });
});
