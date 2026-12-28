// phone-cloth (2026-12-28): the hoops phone row covers every court a player can pick, not Venice alone (coordinator 2026-12-28).
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { FreeCamera, HemisphericLight, NullEngine, Scene, TransformNode, Vector3 } from '@babylonjs/core';
import budget from '../config/mobileBudget.json';
import { COURT_LOCATIONS, readyCourtLocations } from './courtLocations';
import { COURT_PHONE_SET, courtSetPieces, mountCourtPhoneSet } from './courtPhoneSet';
import { SET_PREFIX } from '../scene/staticSetMerge';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';

const knob = (id: string, v: number): void => { setFeelUser(true); setFeelSession(null); setFeelOverride(id, v); };
let engine: NullEngine | null = null;
afterEach(() => { resetFeelForTests(); engine?.dispose(); engine = null; });
/** A canvas that takes every call: the decor's painted textures need one headless, and nothing here reads a pixel. */
const ctx2d = (): unknown => new Proxy({}, { get: (_t, k) => (k === 'canvas' ? {} : k === 'getImageData' || k === 'createImageData' ? (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray((w || 1) * (h || 1) * 4) }) : () => ({ addColorStop: () => undefined, width: 0 })), set: () => true });
class FakeCanvas { width: number; height: number; constructor(w: number, h: number) { this.width = w; this.height = h; } getContext(): unknown { return ctx2d(); } }
function court(id: keyof typeof COURT_LOCATIONS, tier = 'mobile'): { s: Scene; root: TransformNode } {
  engine = new NullEngine({ renderWidth: 844, renderHeight: 390, textureSize: 512, deterministicLockstep: false, lockstepMaxSteps: 1 });
  (engine as unknown as { createCanvas: (w: number, h: number) => unknown }).createCanvas = (w, h) => new FakeCanvas(w, h);
  const s = new Scene(engine); s.metadata = { felTier: tier };
  const cam = new FreeCamera('cam', new Vector3(0, 6, 14), s); cam.setTarget(Vector3.Zero()); new HemisphericLight('h', Vector3.Up(), s);
  const root = new TransformNode('venue', s); COURT_LOCATIONS[id].decorate?.(s, root);
  for (const t of s.textures) (t as unknown as { isReady: () => boolean }).isReady = () => true;   // no picture loads headless, and none is looked at
  return { s, root };
}
/** What the decor draws with all of it in view: a draw a mesh, or a draw a look of a merged set. */
async function decorDraws(id: keyof typeof COURT_LOCATIONS, on: number): Promise<number> {
  knob('perf.courtPhoneSet', on);
  const { s, root } = court(id), n = courtSetPieces(root).length;
  for (const m of courtSetPieces(root)) m.alwaysSelectAsActiveMesh = true;
  const h = mountCourtPhoneSet(s, root);
  if (!h) return n;
  for (let i = 0; i < 300 && (!h.stats().batches || h.stats().on < h.stats().batches); i++) { s.render(); await new Promise((r) => setTimeout(r, 10)); }
  const st = h.stats(); expect(st.on, st.why.join(' ; ')).toBe(st.batches); expect(st.batches).toBeGreaterThan(0);
  if (process.env.SHOW) console.log('SHOW', id, n, JSON.stringify(st));
  return st.looks + n - st.pieces;
}

/** Everything else in 1v1's worst phone frame on that court (the bodies, the ink, the shadow bake, the ground, the kit, the HUD marks): the frame's real
 *  draws less its decor's (scripts/probes/phone-cloth/cloth.mts, 844x390 and 390x844, the worse of the two; the rooftop with its night look on). */
/** The three set courts (recgym, lot, nightrun; courtSets.ts) build their decor merged already (three draws a set), so they have no piece for this
 *  merge and their number is the WHOLE worst 1v1 phone frame, from scripts/probes/_perf-sweep.mts at 390x844 (docs/SPEC-COURT-LOCATIONS.md,
 *  "Three more courts"). Not yet counted sideways with cloth.mts as the four above were. */
const REST: Readonly<Record<string, number>> = { blossom: 84, orbit: 66, canopy: 85, rooftop: 81, recgym: 64, lot: 66, nightrun: 70 };
const ROW = budget.modes.onevone.budget.drawCalls;

describe('a picked court on a phone (perf.courtPhoneSet)', () => {
  it('the knob ships at its constant', () => {
    const k = FEEL_KNOB_BY_ID.get('perf.courtPhoneSet')!;
    expect([k.def, k.min, k.max, k.step]).toEqual([COURT_PHONE_SET, 0, 1, 1]);
    expect(readFileSync('lib/babylon/nexus/courtPhoneSet.ts', 'utf8')).toContain(`export const COURT_PHONE_SET = ${k.def};`);
  });
  it('every court a player can pick has been counted: a new one needs its own number here', () => {
    expect(Object.keys(REST).sort()).toEqual(readyCourtLocations().map((l) => l.id).filter((id) => id !== 'venice').sort());
  });
  for (const id of ['blossom', 'orbit', 'canopy', 'rooftop'] as const) {
    it(`${id}: with every tree and light in view, the frame is inside 1v1's row of ${ROW}`, async () => {
      const n = await decorDraws(id, 1);
      expect(REST[id] + n, `${n} draws of decor`).toBeLessThanOrEqual(ROW);
    }, 30_000);
  }
  for (const id of ['recgym', 'lot', 'nightrun'] as const) {
    it(`${id}: a set court has no piece to merge, and its whole frame is inside 1v1's row of ${ROW}`, async () => {
      const n = await decorDraws(id, 1);
      expect(n).toBe(0);
      expect(REST[id]).toBeLessThanOrEqual(ROW);
    }, 30_000);
  }
  it('control: a draw a piece, as before, is over the row on the two courts with trees and on the rooftop', async () => {
    for (const id of ['blossom', 'canopy', 'rooftop'] as const) { expect(REST[id] + await decorDraws(id, 0), id).toBeGreaterThan(ROW); engine?.dispose(); }
  });
  it('a tree the camera fades puts back its own quarter only, and everything comes back on dispose', async () => {
    knob('perf.courtPhoneSet', 1);
    const { s, root } = court('blossom'); for (const m of courtSetPieces(root)) m.alwaysSelectAsActiveMesh = true;
    const h = mountCourtPhoneSet(s, root)!;
    for (let i = 0; i < 300 && (!h.stats().batches || h.stats().on < h.stats().batches); i++) { s.render(); await new Promise((r) => setTimeout(r, 10)); }
    const all = h.stats().batches; expect(h.stats().on, h.stats().why.join(' ; ')).toBe(all); expect(all).toBeGreaterThanOrEqual(4);
    const leaf = s.meshes.find((m) => /^loc_blossom_head_/.test(m.name))!;
    leaf.visibility = 0.5; s.render(); expect(h.stats().on).toBe(all - 1);
    leaf.visibility = 1; s.render(); expect(h.stats().on).toBe(all);
    h.dispose(); s.render(); expect(s.meshes.some((m) => m.name.startsWith(SET_PREFIX))).toBe(false);
    expect(courtSetPieces(root).every((m) => m.layerMask === 0x0fffffff)).toBe(true);
  }, 30_000);
  it('nothing on a computer, at 0, or on a court with none of it', () => {
    knob('perf.courtPhoneSet', 1); { const c = court('blossom', 'desktop'); expect(mountCourtPhoneSet(c.s, c.root)).toBeNull(); engine?.dispose(); }
    { const c = court('orbit'); expect(mountCourtPhoneSet(c.s, c.root)).toBeNull(); engine?.dispose(); }
    knob('perf.courtPhoneSet', 0); const c = court('blossom'); expect(mountCourtPhoneSet(c.s, c.root)).toBeNull();
  });
});
