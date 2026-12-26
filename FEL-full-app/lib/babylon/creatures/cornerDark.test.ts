import { describe, expect, it } from 'vitest';
import type { Scene } from '@babylonjs/core';
import { keepOutOfCornerDark } from './cornerDark';

const list = (...n: string[]) => ({ data: n.map((name) => ({ getMesh: () => ({ name }) })), length: n.length });
describe('the sculpted bodies stay out of the corner-darkening', () => {
  it('their draws are left out, everything else goes through; a new buffer is taken up, and the old way comes back', () => {
    const seen: string[][] = [], own = (...l: ReturnType<typeof list>[]) => { seen.push(l.slice(0, 4).flatMap((x) => x.data.slice(0, x.length).map((s) => s.getMesh().name))); };
    const buf = () => ({ customRenderFunction: own as (...a: unknown[]) => void }), a = buf(), b = buf(), s = { geometryBufferRenderer: null as null | { getGBuffer(): unknown } };
    const k = keepOutOfCornerDark(s as unknown as Scene, (m) => m.name === 'foe'); k.sync();
    s.geometryBufferRenderer = { getGBuffer: () => a }; k.sync(); k.sync();
    a.customRenderFunction(list('court', 'foe', 'you'), list('fence'), list(), list('foe')); expect(seen.pop()).toEqual(['court', 'you', 'fence']);
    s.geometryBufferRenderer = { getGBuffer: () => b }; k.sync(); expect(a.customRenderFunction).toBe(own); b.customRenderFunction(list('foe'), list(), list(), list()); expect(seen.pop()).toEqual([]);
    k.dispose(); expect(b.customRenderFunction).toBe(own);
  });
});
