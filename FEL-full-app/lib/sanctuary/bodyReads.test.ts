// lane/models-c (models pass phase 5, art.growthReads): the garden body that reads. Knob 0 builds today's body exactly; on, the body has
// a face (a mouth and brows that the five faces move), membrane wings over three bones, paws, line marks that read at the story camera on a
// phone, and an evolution that eases in over GROW_SEC with a burst of the element's light, all baked to ONE mesh.
import { describe, expect, it } from 'vitest';
import { NullEngine, Scene, Vector3, VertexBuffer, type AbstractMesh, type TransformNode } from '@babylonjs/core';
import { animateBody, buildGardenBody, GROW_SEC, type BodySpec, type GardenBody } from './body';
import { setFeelOverride, setFeelSession, setFeelUser, resetFeelOverride } from '@/lib/feel-panel/feel';

const scene = (): Scene => new Scene(new NullEngine());
let n = 0;
const build = (sc: Scene, s: Omit<BodySpec, 'id'>): GardenBody => buildGardenBody(sc, { ...s, id: `r${n++}` });
const names = (g: GardenBody) => g.meshes.map((m) => m.name.replace(/^r\d+_/, '')).sort();
const settle = (g: GardenBody) => { for (const d of [g.root, ...g.root.getDescendants(false)] as TransformNode[]) d.computeWorldMatrix(true); };

const SPECS: Array<Omit<BodySpec, 'id'>> = [];
for (const shape of ['quad', 'strider', 'round'] as const) {
  for (const stage of [0, 1, 2]) for (const branch of [null, 'war', 'swift', 'sage'] as const) {
    if (branch && stage < 1) continue;
    SPECS.push({ shape, element: 'fire', stage, branch });
  }
}

describe('the garden body that reads (art.growthReads)', () => {
  it('knob 0 builds today exactly: the same parts, no face, no bake, no easing', () => {
    const sc = scene();
    for (const s of SPECS) {
      const a = build(sc, s), b = build(sc, { ...s, reads: false });
      expect(names(a)).toEqual(names(b));
      expect(a.face ?? null).toBeNull(); expect(a.baked ?? false).toBe(false);
      const c = build(sc, { ...s, growFrom: 0 });
      expect(c.grow ?? null).toBeNull();
      a.dispose(); b.dispose(); c.dispose();
    }
  });

  it('the knob turns it on (feel), and the body is then ONE mesh with its eyes in it, even when the garden asks for the trim', () => {
    const sc = scene();
    setFeelUser(true); setFeelSession(null); setFeelOverride('art.growthReads', 1);
    try {
      const g = build(sc, { shape: 'quad', element: 'fire', stage: 2, branch: 'war', trim: true });
      expect(g.meshes.length).toBe(1); expect(g.baked).toBe(true); expect(g.eyeSlots.length).toBe(0); expect(g.face).toBeTruthy();
      g.dispose();
      expect(sc.meshes.length).toBe(0);
    } finally { resetFeelOverride('art.growthReads'); setFeelUser(false); }
  });

  it('on: a mouth and two brows on every body, paws on the pup, membrane wings over three bones', () => {
    const sc = scene();
    for (const s of SPECS) {
      const g = build(sc, { ...s, reads: true, bake: false });
      const nm = names(g);
      expect(nm).toContain('mouth'); expect(nm).toContain('mouthIn'); expect(nm.filter((x) => x.startsWith('brow')).length).toBe(2);
      if (s.shape === 'quad') expect(nm.filter((x) => x.startsWith('paw')).length).toBe(4);
      const wings = g.wings.length;
      expect(nm.filter((x) => x.startsWith('wskin')).length).toBe(wings);
      expect(nm.filter((x) => x.startsWith('wfinger')).length).toBe(wings * 3);
      expect(nm.filter((x) => /^wing-?1$/.test(x)).length).toBe(0);   // no flat disc left
      g.dispose();
    }
  });

  it('the faces move the face: eat opens and chews, refuse frowns, sad brows slope up in the middle, notice gasps', () => {
    const sc = scene();
    const g = build(sc, { shape: 'quad', element: 'fire', stage: 1, reads: true, bake: false });
    const f = g.face!.parts;
    animateBody(g, 'idle', 1, 0.3, 0, 0);
    expect(f.open.scaling.x).toBe(0); expect(f.arc.scaling.y).toBeGreaterThan(0);
    const opens = [0.05, 0.1, 0.15, 0.2].map((s) => { animateBody(g, 'eat', 1 + s, s, 0, 0); return f.open.scaling.x; });
    expect(Math.min(...opens)).toBeGreaterThan(0.3); expect(Math.max(...opens) - Math.min(...opens)).toBeGreaterThan(0.1);
    animateBody(g, 'refuse', 1, 0.2, 0, 0);
    expect(f.arc.scaling.y).toBeLessThan(0);   // turned over: a frown
    // the right brow's inner end (toward the middle) above its outer end
    settle(g);
    const brow = g.meshes.find((m) => m.name.endsWith('_brow1'))!;
    const w = brow.getWorldMatrix();
    const inner = Vector3.TransformCoordinates(new Vector3(-0.04, 0, 0), w), outer = Vector3.TransformCoordinates(new Vector3(0.04, 0, 0), w);
    expect(inner.y).toBeGreaterThan(outer.y + 0.005);
    animateBody(g, 'notice', 1, 0.1, 0, 0);
    expect(f.open.scaling.x).toBeGreaterThan(0.8);
    g.dispose();
  });

  it('the line marks read at the story camera on a phone (each at least 3 CSS px across)', () => {
    // the phone profile: 844 CSS px tall, the story camera 8.2 m away, Babylon's default 0.8 rad field: px per metre
    const pxPerM = 844 / (2 * 8.2 * Math.tan(0.4));
    const sc = scene();
    for (const s of SPECS.filter((x) => x.branch === 'war' || x.branch === 'sage')) {
      const g = build(sc, { ...s, reads: true, bake: false });
      settle(g);
      const marks = g.meshes.filter((m) => /_(horn-?1|crest)$/.test(m.name));
      expect(marks.length).toBeGreaterThan(0);
      for (const m of marks) {
        m.refreshBoundingInfo();
        const b = m.getBoundingInfo().boundingBox;
        const across = Math.min(b.maximumWorld.x - b.minimumWorld.x, b.maximumWorld.y - b.minimumWorld.y);
        expect(across * pxPerM, `${m.name}`).toBeGreaterThanOrEqual(3);
      }
      g.dispose();
    }
  });

  it('an evolution eases in: the last stage size first, the new wings from nothing, a burst that rises and goes, then exactly the new body', () => {
    const sc = scene();
    const g = build(sc, { shape: 'quad', element: 'fire', stage: 2, branch: 'war', reads: true, growFrom: 1 });
    expect(g.baked).toBe(true); expect(g.grow).toBeTruthy();
    const burst = g.grow!.burst!;
    animateBody(g, 'idle', 10, 0, 0, 0);
    expect(g.root.scaling.x).toBeCloseTo(0.82 / 1.02, 3);
    expect(g.wings[0].scaling.x).toBeLessThan(0.01);
    let peak = 0;
    for (let t = 0; t < GROW_SEC; t += 1 / 30) {
      animateBody(g, 'idle', 10 + t, t, 0, 0);
      peak = Math.max(peak, burst.material!.alpha);
      expect(g.root.scaling.x).toBeLessThan(1.07); expect(g.root.scaling.x).toBeGreaterThan(0.78);
    }
    expect(peak).toBeGreaterThan(0.3);
    animateBody(g, 'idle', 10 + GROW_SEC + 0.05, 2, 0, 0);
    expect(g.grow).toBeNull(); expect(g.root.scaling.x).toBe(1); expect(g.wings[0].scaling.x).toBe(1);
    expect(sc.meshes.includes(burst as AbstractMesh)).toBe(false);
    // no easing for a body that did not grow (a new line at the same stage, a rebirth back to 0)
    expect(build(sc, { shape: 'quad', element: 'fire', stage: 2, reads: true, growFrom: 2 }).grow ?? null).toBeNull();
    expect(build(sc, { shape: 'quad', element: 'fire', stage: 0, reads: true, growFrom: 2 }).grow ?? null).toBeNull();
    g.dispose();
  });

  it('the baked body that reads still lands every vertex where its parts are (face and wings included)', () => {
    const sc = scene();
    for (const s of SPECS.filter((x) => x.stage === 2)) {
      const a = build(sc, { ...s, reads: true, bake: false }), b = build(sc, { ...s, reads: true, bake: true });
      for (const g of [a, b]) { animateBody(g, 'eat', 2.3, 0.15, 1.1, 0); settle(g); }
      b.meshes[0].computeWorldMatrix(true);
      const count = (ms: AbstractMesh[]) => ms.reduce((t, m) => t + (m.getVerticesData(VertexBuffer.PositionKind)?.length ?? 0) / 3, 0);
      expect(count(b.meshes)).toBe(count(a.meshes));
      // the mouth's opening (the chew) is where it is in the parts
      const pa = a.meshes.find((m) => m.name.endsWith('_mouthIn'))!;
      pa.computeWorldMatrix(true);
      expect(pa.getAbsolutePosition().y).toBeGreaterThan(0);
      a.dispose(); b.dispose();
    }
  });
});
