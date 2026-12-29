// owner 2026-12-26: each hoops court its own floor colours (court.ownFloor). The table's rules on the paint itself, the off value, and that the
// repaint draws the lines exactly where the spec's painter does. What the light does to them is measured on screen: scripts/probes/court-look.
import { readFileSync } from 'node:fs';
import { DynamicTexture, MeshBuilder, NullEngine, PBRMaterial, Scene, TransformNode, type StandardMaterial } from '@babylonjs/core';
import { describe, expect, it, vi } from 'vitest';
import { applyOceanCourt } from '../visual/CourtSurface';
import { mountPlayerRing, RING_EDGE_PX } from '../visual/PlayerRing';
import { COURT_LOCATION_IDS } from './courtLocations';
import { COURT_OWN_FLOOR, COURT_PAINT, courtPaintFor, drawCourtPaint, HALF_COURT, paintCourtFloor, SET_FLOOR_COURTS, type CourtPaint } from './courtPaint';
import { mountRooftopNight } from './rooftopNight';
import { applyActiveArtSkins, COURT_DECAL_NAME } from '@/lib/modes/art/apply-art-card';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';

type V3 = [number, number, number];
const rgb = (h: string): V3 => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as V3;
const lin = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const lum = (h: string): number => { const [r, g, b] = rgb(h).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a: string, b: string): number => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
// what a protan and a deutan eye sees (Machado 2009, severity 1), and the CIE76 distance there
const SIGHT: Record<string, V3[] | null> = {
  full: null,
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
};
const lab = (h: string, M: V3[] | null): V3 => {
  let l = rgb(h).map(lin) as V3;
  if (M) l = M.map((r) => Math.max(0, Math.min(1, r[0] * l[0] + r[1] * l[1] + r[2] * l[2]))) as V3;
  const f = (t: number): number => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * l[0] + 0.3576 * l[1] + 0.1805 * l[2]) / 0.95047), y = f(0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]), z = f((0.0193 * l[0] + 0.1192 * l[1] + 0.9505 * l[2]) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
};
const dE = (a: string, b: string, M: V3[] | null): number => { const p = lab(a, M), q = lab(b, M); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };

/** Venice's own floor (visual/CourtSurface.ts), which the owner keeps, and the blue the four picked courts are on with the knob off. */
const VENICE: Pick<CourtPaint, 'floor' | 'key' | 'line'> = { floor: '#1F5A8E', key: '#0B2B52', line: '#F4F8FB' }, BLUE: typeof VENICE = { floor: '#1B7FB5', key: '#1B7FB5', line: '#F2F6FF' };
const courts = Object.entries(COURT_PAINT);

describe('each court its own floor', () => {
  it('ships on beside its knob (owner 2026-12-27), and off no court is repainted', () => {
    expect(COURT_OWN_FLOOR).toBe(1); expect(courtPaintFor('blossom')).toBe(COURT_PAINT.blossom);
    expect(FEEL_KNOB_BY_ID.get('court.ownFloor')?.def).toBe(COURT_OWN_FLOOR);
    for (const id of [...COURT_LOCATION_IDS, 'nowhere', null, undefined]) expect(courtPaintFor(id, false)).toBeNull();
  });

  it('every picked court has a paint; Venice keeps its blue', () => {
    // (2026-12-28: was `COURT_LOCATION_IDS.filter((id) => id !== 'venice')`. The three courts of nexus/courtSets.ts paint their own
    // floor in decorate(), so they are left out by name, SET_FLOOR_COURTS, and get no paint here.)
    expect(courts.map(([id]) => id).sort()).toEqual(COURT_LOCATION_IDS.filter((id) => id !== 'venice' && !(SET_FLOOR_COURTS as readonly string[]).includes(id)).sort());
    for (const id of SET_FLOOR_COURTS) expect(courtPaintFor(id, true)).toBeNull();
    expect(courtPaintFor('venice', true)).toBeNull(); expect(courtPaintFor('nowhere', true)).toBeNull();
    for (const [id, P] of courts) expect(courtPaintFor(id, true)).toBe(P);
  });

  it('the lines stand off the floor and off the paint area by at least what the blue court\'s do (4.0 on the paint, over 3:1 on screen)', () => {
    expect(ratio(BLUE.line, BLUE.floor)).toBeGreaterThan(4);   // the control: the floor these courts are on today
    for (const [id, P] of courts) { expect(ratio(P.line, P.floor), id).toBeGreaterThanOrEqual(4.4); expect(ratio(P.line, P.key), id).toBeGreaterThanOrEqual(4.4); }
  });

  it('the player\'s ring (cyan) and the ball (orange) stand off every floor and paint area at least as well as off the blue', () => {
    for (const thing of ['#22d3ee', '#cc6d35']) for (const [id, P] of courts) for (const part of [P.floor, P.key]) {
      // ('full' distance: hue counts for the ring and the ball; the blue court is the control)
      expect(Math.max(ratio(thing, part) / ratio(thing, BLUE.floor), dE(thing, part, null) / dE(thing, BLUE.floor, null)), `${id} ${part} ${thing}`).toBeGreaterThanOrEqual(1);
    }
  });

  it('a floor too light for the ring alone gives it a dark edge: well off the floor, and the cyan and the contest\'s gold well off it', () => {
    for (const [id, P] of courts) {
      const alone = ratio('#22d3ee', P.floor);
      if (alone >= 4) { expect(P.ringEdge, id).toBeUndefined(); continue; }
      expect(ratio(P.ringEdge!, P.floor), id).toBeGreaterThanOrEqual(3); for (const ring of ['#22d3ee', '#ffd75e']) expect(ratio(ring, P.ringEdge!), id).toBeGreaterThanOrEqual(7);
    }
    expect(COURT_PAINT.blossom.ringEdge).toBeTruthy();
  });

  it('the edge is drawn on the ring\'s own canvas, and only where the court gave one: no mesh, material or texture more', () => {
    const count = (edge?: string) => {
      const strokes: [string, number][] = [], g: Record<string, unknown> = {};
      const ctx = new Proxy(g, { get: (t, k) => (k === 'stroke' ? () => { strokes.push([String(t.strokeStyle), Number(t.lineWidth)]); } : k in t ? t[k as string] : () => {}), set: (t, k, v) => { t[k as string] = v; return true; } });
      vi.stubGlobal('OffscreenCanvas', class { constructor(public width: number, public height: number) {} getContext(): unknown { return ctx; } });   // node has none
      const spy = vi.spyOn(DynamicTexture.prototype, 'getContext').mockReturnValue(ctx as never), up = vi.spyOn(DynamicTexture.prototype, 'update').mockImplementation(() => {});
      const engine = new NullEngine(), scene = new Scene(engine); if (edge) scene.metadata = { felRingEdge: edge };
      mountPlayerRing(scene, new TransformNode('hero', scene), { color: '#22d3ee' });
      const n = [scene.meshes.length, scene.materials.length, scene.textures.length]; engine.dispose(); spy.mockRestore(); up.mockRestore(); vi.unstubAllGlobals();
      return { strokes, n };
    };
    const off = count(), on = count('#12040f');
    expect(on.n).toEqual(off.n); expect(on.strokes[0]).toEqual(['#12040f', RING_EDGE_PX]); expect(on.strokes.slice(1)).toEqual(off.strokes);
    expect(108 + RING_EDGE_PX / 2).toBeLessThan(128);
  });

  it('3-Point and Dunk Duel keep the picked court\'s floor: the old blue sheet stands down where the court painted its own, and only there', () => {
    const run = (paint: boolean) => {
      const ctx = new Proxy({}, { get: (_t, k) => (k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop: () => {} }) : k === 'getImageData' ? () => null : () => {}), set: () => true });
      vi.stubGlobal('OffscreenCanvas', class { constructor(public width: number, public height: number) {} getContext(): unknown { return ctx; } });
      const up = vi.spyOn(DynamicTexture.prototype, 'update').mockImplementation(() => {});
      const engine = new NullEngine(), scene = new Scene(engine), root = new TransformNode('nexus_basketball_h2h', scene);
      const ground = MeshBuilder.CreateGround('venue_ground', { width: 16, height: 19 }, scene), mat = new PBRMaterial('nexus_groundMat', scene); ground.parent = root; ground.material = mat;
      mat.albedoTexture = new DynamicTexture('court', { width: 1024, height: 1024 }, scene, false);
      expect(paintCourtFloor(scene, root, 'canopy', courtPaintFor('canopy', paint))).toBe(paint);
      const laid = applyOceanCourt(scene, 'venice'), out = [laid, ground.material === mat];
      engine.dispose(); up.mockRestore(); vi.unstubAllGlobals();
      return out;
    };
    expect(run(true)).toEqual([false, true]); expect(run(false)).toEqual([true, false]);
  });

  it('a player\'s own court art still wins: it is laid on top of the painted floor, and neither the paint nor the rooftop\'s night touches it', () => {
    const engine = new NullEngine(), scene = new Scene(engine), root = new TransformNode('nexus_basketball_h2h', scene);
    const ground = MeshBuilder.CreateGround('venue_ground', { width: 16, height: 14 }, scene); ground.parent = root; ground.material = new PBRMaterial('nexus_groundMat', scene);
    applyActiveArtSkins(scene, ['court'], () => 'data:image/png;base64,iVBORw0KGgo=');
    const art = scene.getMeshByName(COURT_DECAL_NAME)!, mat = art.material as StandardMaterial, was = mat.diffuseColor.asArray(), tex = mat.diffuseTexture;
    paintCourtFloor(scene, root, 'rooftop'); mountRooftopNight(scene, root, { minX: -8, maxX: 8, minZ: -7 }).dim();
    expect(art.position.y).toBeGreaterThan(ground.getBoundingInfo().boundingBox.maximumWorld.y); expect(art.isVisible && art.isEnabled()).toBe(true);
    expect(art.material).toBe(mat); expect(mat.diffuseTexture).toBe(tex); expect(mat.diffuseColor.asArray()).toEqual(was);
    engine.dispose();
  });

  it('Venice\'s floor here is the one it is drawn with', () => { const src = readFileSync('lib/babylon/visual/CourtSurface.ts', 'utf8'); for (const h of [VENICE.floor, VENICE.key, VENICE.line]) expect(src).toContain(`'${h}'`); });

  it('any two courts are told apart by their floors, with full sight and without the red-green axis', () => {
    const all: [string, Pick<CourtPaint, 'floor' | 'key' | 'line'>][] = [['venice', VENICE], ...courts];
    for (const [sight, M] of Object.entries(SIGHT)) for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++)
      expect(dE(all[i][1].floor, all[j][1].floor, M), `${all[i][0]} / ${all[j][0]} (${sight})`).toBeGreaterThanOrEqual(20);
    // the control: a red and a green of one lightness pass with full sight and fail without the axis
    expect(dE('#a05a3c', '#5f7a3c', null)).toBeGreaterThan(20); expect(dE('#a05a3c', '#5f7a3c', SIGHT.deutan)).toBeLessThan(20);
  });

  it('the lines are drawn where the spec\'s painter draws them (NexusWebScene, case halfcourt)', () => {
    const src = readFileSync('lib/babylon/nexus/NexusWebScene.ts', 'utf8'), at = src.indexOf("case 'halfcourt':"), body = src.slice(at, src.indexOf('break;', at));
    expect(body).toContain('box(40, 40, S - 80, S - 80);'); expect(body).toContain('box(S / 2 - 150, 40, 300, 190);');
    expect(body).toContain('arc(S / 2, 230, 150, 0, Math.PI);'); expect(body).toContain('arc(S / 2, 40, 380, 0.35, Math.PI - 0.35);');
    expect(src).toContain('ctx.lineWidth = 6;');
    expect(HALF_COURT).toEqual({ inset: 40, keyHalf: 150, keyDeep: 190, ftR: 150, arcR: 380, arcFrom: 0.35, lineW: 6 });
    const calls: string[] = [];
    const g = new Proxy({}, { get: (_t, k) => (...a: number[]) => { calls.push(`${String(k)}(${a.map((n) => +n.toFixed(4)).join(',')})`); }, set: () => true }) as unknown as CanvasRenderingContext2D;
    drawCourtPaint(g, 1024, COURT_PAINT.blossom);
    for (const c of ['strokeRect(40,40,944,944)', 'strokeRect(362,40,300,190)', 'arc(512,230,150,0,3.1416)', 'arc(512,40,380,0.35,2.7916)']) expect(calls).toContain(c);
  });
});
