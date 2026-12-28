// phone-cloth (2026-12-28): a kit garment is not pulled toward the camera (art.clothWhole), so from a game camera it is not broken into specks.
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Mesh, NullEngine, PBRMaterial, Scene, VertexData } from '@babylonjs/core';
import { CLOTH_WHOLE, GARMENT_INFLATE, GARMENT_Z_OFFSET, clothWholeOn, garmentZOffset, liftOffBody } from './garmentFixes';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';

const knob = (v: number): void => { setFeelUser(true); setFeelSession(null); setFeelOverride('art.clothWhole', v); };
afterEach(() => resetFeelForTests());
const garment = (s: Scene): Mesh => {
  const m = new Mesh('Kit_tops_top_tee', s), v = new VertexData(); v.positions = [0, 0, 0, 1, 0, 0, 0, 1, 0]; v.normals = [0, 0, 1, 0, 0, 1, 0, 0, 1]; v.indices = [0, 1, 2]; v.applyToMesh(m);
  m.material = new PBRMaterial('jersey.top_tee', s); return m;
};
/** How far a polygon offset factor pulls a face forward, in metres: the depth one of its pixels spans, by the factor. */
const pull = (factor: number, playerPx: number, tiltDeg: number): number => Math.abs(factor) * (1.85 / playerPx) * Math.tan(tiltDeg * Math.PI / 180);

describe('whole shirts from a game camera (art.clothWhole)', () => {
  it('ships at its constant', () => { expect(FEEL_KNOB_BY_ID.get('art.clothWhole')!.def).toBe(CLOTH_WHOLE); });
  it('1 = no offset on a garment as it is dressed; 0 = the old one, and a change is followed at the next dressing', () => {
    const s = new Scene(new NullEngine()), m = garment(s), mat = m.material!;
    knob(0); expect(clothWholeOn()).toBe(false); liftOffBody(m, 'tops'); expect(mat.zOffset).toBe(GARMENT_Z_OFFSET);
    knob(1); expect(clothWholeOn()).toBe(true); liftOffBody(m, 'tops'); expect(mat.zOffset).toBe(0); expect(mat.zOffsetUnits).toBe(0);
  });
  it('why: at a phone 1v1 size the old offset out-pulls the cloth that lies over the shorts, up close it does not', () => {
    const over = Math.abs(GARMENT_INFLATE.shorts - GARMENT_INFLATE.tops) + 0.006;   // what the shirt is kept off the shorts by (kit.layerGap: 6 mm)
    expect(pull(GARMENT_Z_OFFSET, 180, 45)).toBeGreaterThan(over * 2);
    expect(pull(GARMENT_Z_OFFSET, 1600, 45)).toBeLessThan(over);
  });
  it('the code-built clothes take the same number', () => { expect(readFileSync('lib/babylon/creator/clothes/renderClothes.ts', 'utf8')).toContain('m.zOffset = garmentZOffset();'); });
});
