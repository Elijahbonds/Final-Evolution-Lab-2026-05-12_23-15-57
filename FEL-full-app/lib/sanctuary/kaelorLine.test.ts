// lane/models-k (models pass phase 8, art.kaelorLine): the Kaelor line. Knob 0 builds today's body exactly (no caller passes a frame);
// on, a partner at stage 2 grows the frame (swept membrane wings, a long tail with a fin, a brow horn, a chest plate) and the finish its
// care line picks once its chapter opened it, in the garden (trimmed, baked) and on the road (one mesh inside the capsule's reach).
import { describe, expect, it } from 'vitest';
import { FreeCamera, NullEngine, Scene, Vector3, VertexBuffer, type TransformNode } from '@babylonjs/core';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import type { AdventureActor, PartnerDef } from '@/lib/babylon/adventure/contracts';
import { animateBody, buildGardenBody, type BodySpec, type GardenBody } from './body';
import {
  ART_KAELOR_LINE, FINISH_OF_LINE, KAELOR_FINISHES, chapterReached, finishFor, kaelorFor, openedFinishes, type KaelorFinish, type KaelorSpec,
} from './kaelorLine';
import { buildRoadCreatureBody, partnerRoadSpec } from '@/lib/babylon/adventure/world/creatureBody';

const withKnobs = <T,>(v: Record<string, number>, f: () => T): T => {
  setFeelUser(true); setFeelSession(null);
  for (const [k, x] of Object.entries(v)) setFeelOverride(k, x);
  try { return f(); } finally { for (const k of Object.keys(v)) resetFeelOverride(k); setFeelUser(false); }
};
const scene = (): Scene => { const sc = new Scene(new NullEngine()); new FreeCamera('cam', new Vector3(0, 2, -8), sc); return sc; };
let n = 0;
const build = (sc: Scene, s: Omit<BodySpec, 'id'>): GardenBody => buildGardenBody(sc, { ...s, id: `kl${n++}` });
const names = (g: GardenBody) => g.meshes.map((m) => m.name.replace(/kl\d+_?/g, '')).sort();
const ALL: KaelorSpec = { opened: KAELOR_FINISHES };
const LINE_OF: Readonly<Record<KaelorFinish, BodySpec['branch']>> = { ember: 'war', sand: 'swift', tide: 'sage', court: null };
const SHAPES = ['quad', 'strider', 'round'] as const;
const story = (chapterId: string | null, flags: Record<string, boolean> = {}) => ({ chapterId, flags });

describe('the Kaelor line (art.kaelorLine)', () => {
  it('ships 1 (lane/kaelor-wings: the wings rebuilt read as wings on every sheet and the row holds); at 0 no caller gets a frame, and a body without one is built exactly as before', () => {
    expect(ART_KAELOR_LINE).toBe(1);
    expect(kaelorFor(story('ch07'))).not.toBeNull();
    expect(withKnobs({ 'art.kaelorLine': 1 }, () => kaelorFor(story('ch07')))).not.toBeNull();
    expect(withKnobs({ 'art.kaelorLine': 0 }, () => kaelorFor(story('ch07')))).toBeNull();
    const sc = scene();
    for (const shape of SHAPES) for (const stage of [0, 1, 2]) for (const branch of [null, 'war', 'swift', 'sage'] as const) {
      for (const extra of [{}, { reads: true }, { trim: true }] as const) {
        const a = build(sc, { shape, element: 'fire', stage, branch, ...extra }), b = build(sc, { shape, element: 'fire', stage, branch, kaelor: null, ...extra });
        expect(names(b)).toEqual(names(a));
        expect(b.meshes.map((m) => m.getTotalVertices())).toEqual(a.meshes.map((m) => m.getTotalVertices()));
        a.dispose(); b.dispose();
      }
    }
    // and a frame below stage 2 changes nothing (the frame is the last stage's)
    for (const shape of SHAPES) for (const stage of [0, 1]) {
      const a = build(sc, { shape, element: 'fire', stage, branch: 'war' }), b = build(sc, { shape, element: 'fire', stage, branch: 'war', kaelor: ALL });
      expect(names(b)).toEqual(names(a));
      a.dispose(); b.dispose();
    }
  });

  it('the care picks the finish (War Ember, Swift Sand, Sage Tide, no line Court); a closed finish shows the bare frame', () => {
    expect(FINISH_OF_LINE).toEqual({ war: 'ember', swift: 'sand', sage: 'tide', none: 'court' });
    expect(finishFor('war', KAELOR_FINISHES)).toBe('ember');
    expect(finishFor(null, KAELOR_FINISHES)).toBe('court');
    expect(finishFor('swift', ['ember', 'court'])).toBeNull();
    expect(finishFor('sage', ['ember', 'court', 'sand'])).toBeNull();
  });

  it('Ember and Court open from the start; Sand with Chapter 6, Tide with Chapter 7 (current, done, or a later chapter)', () => {
    expect(openedFinishes(null)).toEqual(['ember', 'court']);
    expect(openedFinishes(story('ch02', { 'chapter.ch01.done': true }))).toEqual(['ember', 'court']);
    expect(openedFinishes(story('ch06'))).toEqual(['ember', 'sand', 'court']);
    expect(openedFinishes(story(null, { 'chapter.ch06.done': true }))).toEqual(['ember', 'sand', 'court']);
    expect(openedFinishes(story('ch07'))).toEqual(['ember', 'sand', 'tide', 'court']);
    expect(openedFinishes(story(null, { 'chapter.ch09.done': true }))).toEqual(['ember', 'sand', 'tide', 'court']);
    expect(chapterReached(story(null, { 'chapter.ch06.done': false }), 'ch06')).toBe(false);
    withKnobs({ 'art.kaelorLine': 1 }, () => expect(kaelorFor(story('ch06'))).toEqual({ opened: ['ember', 'sand', 'court'] }));
  });

  it('on: every species grows the frame at stage 2 in every finish, with its own head and colours, and each finish its own parts', () => {
    const sc = scene();
    for (const shape of SHAPES) {
      const plain = build(sc, { shape, element: 'fire', stage: 2, branch: null });
      const bare = build(sc, { shape, element: 'fire', stage: 2, branch: 'swift', kaelor: { opened: [] } });
      const nb = names(bare);
      for (const part of ['k_tail', 'k_fin', 'k_horn', 'k_plate', 'k_wskin-1', 'k_wskin1']) expect(nb, `${shape} ${part}`).toContain(part);
      // its own head: the eyes (and the strider's beak, the sprout's leaves) are still there
      for (const own of names(plain).filter((x) => /eye|shine|beak|leaf|ear|snout/.test(x))) expect(nb, `${shape} keeps ${own}`).toContain(own);
      // the stage's own wings and tail are replaced, not doubled
      expect(nb.filter((x) => /^wing-?1$/.test(x) || x === 'tail')).toEqual([]);
      const parts: Record<KaelorFinish, RegExp> = { ember: /^k_vein|^k_tailvein|^k_backvein/, sand: /^k_band|^k_ring|^k_bband/, tide: /^k_efin|^k_tfin|^k_sheen/, court: /^k_claw|^k_line|^k_arc/ };
      for (const f of KAELOR_FINISHES) {
        const g = build(sc, { shape, element: 'fire', stage: 2, branch: LINE_OF[f], kaelor: ALL });
        const nm = names(g);
        expect(nm.some((x) => parts[f].test(x)), `${shape} ${f}`).toBe(true);
        for (const o of KAELOR_FINISHES) if (o !== f) expect(nm.some((x) => parts[o].test(x)), `${shape} ${f} not ${o}`).toBe(false);
        g.dispose();
      }
      plain.dispose(); bare.dispose();
    }
    expect(sc.meshes.length).toBe(0);
  });

  it('Ember s horn is bigger; Sand s wings are longer than the bare frame s', () => {
    const sc = scene();
    const ext = (g: GardenBody, re: RegExp, axis: 'x' | 'y') => {
      let lo = Infinity, hi = -Infinity;
      for (const m of g.meshes) if (re.test(m.name)) {
        m.computeWorldMatrix(true); const b = m.getBoundingInfo().boundingBox;
        lo = Math.min(lo, b.minimumWorld[axis]); hi = Math.max(hi, b.maximumWorld[axis]);
      }
      return hi - lo;
    };
    const settle = (g: GardenBody) => { for (const d of [g.root, ...g.root.getDescendants(false)] as TransformNode[]) d.computeWorldMatrix(true); };
    const bare = build(sc, { shape: 'quad', element: 'fire', stage: 2, branch: 'swift', kaelor: { opened: [] } }); settle(bare);
    const ember = build(sc, { shape: 'quad', element: 'fire', stage: 2, branch: 'war', kaelor: ALL }); settle(ember);
    const sand = build(sc, { shape: 'quad', element: 'fire', stage: 2, branch: 'swift', kaelor: ALL }); settle(sand);
    expect(ext(ember, /_k_horn$/, 'y')).toBeGreaterThan(ext(bare, /_k_horn$/, 'y') * 1.3);
    expect(ext(sand, /_k_wskin/, 'x')).toBeGreaterThan(ext(bare, /_k_wskin/, 'x') * 1.1);
  });

  it('in the garden: the trim and the bake carry it (one mesh when baked); it animates and disposes clean', () => {
    const sc = scene();
    for (const shape of SHAPES) for (const f of KAELOR_FINISHES) {
      const t = build(sc, { shape, element: 'fire', stage: 2, branch: LINE_OF[f], kaelor: ALL, trim: true });
      const b = build(sc, { shape, element: 'fire', stage: 2, branch: LINE_OF[f], kaelor: ALL, reads: true });
      expect(b.meshes.length).toBe(1);
      expect(b.tail, `${shape} has a tail`).not.toBeNull();
      for (const g of [t, b]) {
        animateBody(g, 'wander', 1.3, 0.4, 1.2, 0);
        animateBody(g, 'happy', 1.4, 0.4, 0, 0);
        sc.render();
      }
      t.dispose(); b.dispose();
    }
    expect(sc.meshes.map((m) => m.name).sort()).toEqual(['sanct_eyes_batch', 'sanct_shines_batch']);   // the garden's eye batch (trim) outlives a body
    expect(sc.transformNodes.length).toBe(0);
  });

  it('lane/kaelor-wings: each wing is at most three meshes straight on its wing node (spars, membrane, Court s lines), so the trimmed partner is lighter than the first frame s', () => {
    const sc = scene();
    // the first frame (lane/models-k), trimmed: quad 25 / 24 / 25 / 26, strider 22 / 22 / 23 / 22, round 22 / 21 / 22 / 21 (ember, sand, tide, court)
    const FIRST: Record<string, readonly number[]> = { quad: [25, 24, 25, 26], strider: [22, 22, 23, 22], round: [22, 21, 22, 21] };
    for (const shape of SHAPES) KAELOR_FINISHES.forEach((f, i) => {
      const g = build(sc, { shape, element: 'fire', stage: 2, branch: LINE_OF[f], kaelor: ALL, trim: true, reads: false });
      for (const w of g.wings) {
        expect(w.getChildren((x) => !(x as { getTotalVertices?: unknown }).getTotalVertices).length, `${shape} ${f}: no node under the wing`).toBe(0);
        const parts = g.meshes.filter((m) => m.parent === w);
        expect(parts.length, `${shape} ${f}`).toBeLessThanOrEqual(f === 'court' ? 3 : 2);
      }
      expect(g.meshes.length, `${shape} ${f}`).toBeLessThanOrEqual(FIRST[shape][i] - 4);
      g.dispose();
    });
  });

  it('the evolution to stage 2 grows the frame s wings in with the ease', () => {
    const sc = scene();
    const g = build(sc, { shape: 'quad', element: 'fire', stage: 2, branch: 'war', kaelor: ALL, reads: true, growFrom: 1 });
    expect(g.grow).not.toBeNull();
    expect(g.wings.every((w) => w.scaling.x < 0.01)).toBe(true);
    g.dispose();
  });

  it('on the road (art.creatureBodyV1): the grown partner wears the frame as ONE mesh, inside the capsule s height and reach', () => {
    withKnobs({ 'art.creatureBodyV1': 1, 'art.kaelorLine': 1 }, () => {
      const sc = scene();
      const actor = (id: string): AdventureActor => ({ id, pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, facingYaw: 0, grounded: true, radius: 0.4, height: 1.8 } as unknown as AdventureActor);
      for (const sp of ['cinderpup', 'strideraptor', 'gardenite']) {
        const def = { kind: 'creature', element: 'fire', name: 'P', creature: { speciesId: sp, stage: 2 } } as unknown as PartnerDef;
        expect(partnerRoadSpec(def, null).kaelor).toEqual({ opened: ['ember', 'court'] });
        for (const f of KAELOR_FINISHES) {
          // the line comes from training (growth.ts branchOf); the frame and the finish are what is measured here, so the spec is set
          const spec = { ...partnerRoadSpec(def, null), branch: LINE_OF[f] ?? null, kaelor: ALL };
          const a = actor(`k_${sp}_${f}`);
          const body = buildRoadCreatureBody(sc, a, spec, 2);
          expect(body.meshes.length).toBe(1);
          sc.render();
          const p = body.meshes[0].getVerticesData(VertexBuffer.PositionKind)!;
          let r = 0, top = 0;
          for (let i = 0; i < p.length; i += 3) { r = Math.max(r, Math.hypot(p[i], p[i + 2])); top = Math.max(top, p[i + 1]); }
          const { x, y } = body.garden.root.scaling;   // lane/creature-size: girth and height may differ on the road (the strider)
          expect(top * y, `${sp} ${f} top`).toBeLessThanOrEqual(a.height);
          expect(r * x, `${sp} ${f} reach`).toBeLessThanOrEqual(1.05);
          body.dispose();
        }
      }
      expect(sc.meshes.length).toBe(0);
    });
  });
});

