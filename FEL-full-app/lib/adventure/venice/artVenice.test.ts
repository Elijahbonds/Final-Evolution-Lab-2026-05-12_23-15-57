// lane/env-venice: the Art · Venice knobs — the shipped values the panel shows, 0 builds nothing, the A/B switch puts back exactly what
// it took, the sea's geometry and the sky's turn (pure), and the walkable world untouched.
import { describe, expect, it } from 'vitest';
import { Color3, DirectionalLight, MeshBuilder, NullEngine, PBRMaterial, Scene, TransformNode, Vector3 } from '@babylonjs/core';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { ART_VENICE_PARTS, BAKE_SUN_U, SUN_LOOK, VENICE_GROUND, VENICE_LOCALS, VENICE_PALM_SWAY, VENICE_PIER, VENICE_PROPS, VENICE_SEA, VENICE_SUN, artReaches, domeYawForSun, mountArtVenice } from './artVenice';
import { SWASH_SHEET, seaGeometry, swashReach } from './veniceSea';
import { buildHubWorld } from './hubWorld';

const KNOBS = ['art.veniceSea', 'art.veniceSun', 'art.veniceGround', 'art.venicePalmSway', 'art.veniceProps', 'art.veniceLocals', 'art.venicePier'] as const;
const withKnobs = <T,>(v: Record<string, number>, f: () => T): T => {
  setFeelUser(true); setFeelSession(null);
  for (const [k, x] of Object.entries(v)) setFeelOverride(k, x);
  try { return f(); } finally { for (const k of Object.keys(v)) resetFeelOverride(k); setFeelUser(false); }
};
/** The hub's pieces as the courts view leaves them (the names the art pass looks for), on a tier. */
function hub(tier: 'desktop' | 'mobile') {
  const scene = new Scene(new NullEngine());
  (scene.metadata ??= {}).felTier = tier;
  const root = new TransformNode('venice_courts', scene);
  const sea = MeshBuilder.CreateGround('venice_sea', { width: 10, height: 10 }, scene); sea.parent = root;
  for (const n of ['venice_sand', 'venice_park', 'venice_bikepath']) { const g = MeshBuilder.CreateGround(n, { width: 10, height: 10 }, scene); g.material = new PBRMaterial(`${n}_mat`, scene); g.parent = root; }
  const sun = new DirectionalLight('fel_sun', new Vector3(-0.6, -1, -0.35).normalize(), scene); sun.intensity = 2.4; sun.diffuse = Color3.FromHexString('#ffb36b');
  return { scene, root, sea, sun };
}

describe('Art · Venice knobs', () => {
  it('the panel shows the shipped values; every knob is 0..2 in the Art · Venice group', () => {
    expect([VENICE_SEA, VENICE_SUN, VENICE_GROUND, VENICE_PALM_SWAY, VENICE_PROPS, VENICE_LOCALS, VENICE_PIER]).toEqual([2, 2, 2, 2, 1, 1, 2]);
    const shipped = { 'art.veniceSea': VENICE_SEA, 'art.veniceSun': VENICE_SUN, 'art.veniceGround': VENICE_GROUND, 'art.venicePalmSway': VENICE_PALM_SWAY, 'art.veniceProps': VENICE_PROPS, 'art.veniceLocals': VENICE_LOCALS, 'art.venicePier': VENICE_PIER };
    for (const id of KNOBS) {
      const k = FEEL_KNOB_BY_ID.get(id)!;
      expect(k, id).toBeTruthy();
      expect(k.def, id).toBe(shipped[id]);
      expect([k.min, k.max, k.step, k.group]).toEqual([0, id === 'art.veniceLocals' ? 1 : 2, 1, 'Art · Venice']);
    }
  });

  it('1 reaches desktop and TV, 2 every tier, 0 none', () => {
    expect([artReaches(0, 'desktop'), artReaches(1, 'desktop'), artReaches(1, 'high'), artReaches(1, 'mobile'), artReaches(2, 'mobile')]).toEqual([false, true, true, false, true]);
  });

  it('every knob at 0 builds nothing and changes nothing', () => {
    const h = hub('desktop');
    const before = { meshes: h.scene.meshes.length, materials: h.scene.materials.length, dir: h.sun.direction.clone(), i: h.sun.intensity };
    const art = withKnobs(Object.fromEntries(KNOBS.map((k) => [k, 0])), () => mountArtVenice(h.scene, h.root));
    expect(art).toBeNull();
    expect(h.scene.meshes.length).toBe(before.meshes);
    expect(h.scene.materials.length).toBe(before.materials);
    expect(h.sun.direction.equalsWithEpsilon(before.dir)).toBe(true);
    expect(h.sun.intensity).toBe(before.i);
    expect(h.sea.isEnabled()).toBe(true);
  });

  it('a phone at 1 builds nothing (desktop and TV only)', () => {
    const h = hub('mobile');
    expect(withKnobs(Object.fromEntries(KNOBS.map((k) => [k, 1])), () => mountArtVenice(h.scene, h.root))).toBeNull();
  });

  it('on: the new sea stands in for the old one (one mesh for one), the sun goes low over the water; off puts back exactly what was there', () => {
    const h = hub('mobile');
    const was = { dir: h.sun.direction.clone(), i: h.sun.intensity, c: h.sun.diffuse.clone() };
    const art = withKnobs(Object.fromEntries(KNOBS.map((k) => [k, 2])), () => mountArtVenice(h.scene, h.root))!;
    expect(art).not.toBeNull();
    const newSea = h.scene.getMeshByName('venice_art_sea')!;
    expect(newSea.isEnabled()).toBe(true);
    expect(h.sea.isEnabled()).toBe(false);
    const toward = new Vector3(...SUN_LOOK.toward).normalize();
    expect(h.sun.direction.equalsWithEpsilon(toward.scale(-1), 1e-6)).toBe(true);
    expect(Math.asin(toward.y) * 180 / Math.PI).toBeGreaterThan(18);
    expect(Math.asin(toward.y) * 180 / Math.PI).toBeLessThan(35);
    expect(toward.x).toBeLessThan(-0.6);   // over the sea (the sea is −x)
    const st = art.state();
    for (const p of ['sea', 'sun', 'ground'] as const) expect(st[p].on, p).toBe(true);
    for (const p of ['palmSway', 'props', 'pier'] as const) expect(st[p].on, `${p} waits for the deferred scenery`).toBe(false);
    expect(st.locals.on).toBe(false);   // a phone never gets the locals
    expect(ART_VENICE_PARTS.length).toBe(7);
    art.setAll(false);
    expect(newSea.isEnabled()).toBe(false);
    expect(h.sea.isEnabled()).toBe(true);
    expect(h.sun.direction.equalsWithEpsilon(was.dir)).toBe(true);
    expect(h.sun.intensity).toBe(was.i);
    expect(h.sun.diffuse.equals(was.c)).toBe(true);
    art.setAll(true);
    expect(newSea.isEnabled()).toBe(true);
    art.dispose();
    expect(h.scene.getMeshByName('venice_art_sea')).toBeNull();
    expect(h.sea.isEnabled()).toBe(true);
    expect(h.sun.direction.equalsWithEpsilon(was.dir)).toBe(true);
  });

  it('the phone loads no photo maps (its texture row is full): the ground is weathered in the shader only', () => {
    const h = hub('mobile');
    const tex0 = h.scene.textures.length;
    const art = withKnobs({ 'art.veniceGround': 2, 'art.veniceSea': 0, 'art.veniceSun': 0, 'art.venicePalmSway': 0 }, () => mountArtVenice(h.scene, h.root))!;
    expect(h.scene.textures.length).toBe(tex0);
    art.dispose();
  });

  it('the walkable world is untouched: the art pass reads no piece and adds none', () => {
    const a = JSON.stringify(buildHubWorld().pieces);
    const h = hub('desktop');
    const art = withKnobs(Object.fromEntries(KNOBS.map((k) => [k, 2])), () => mountArtVenice(h.scene, h.root));
    expect(JSON.stringify(buildHubWorld().pieces)).toBe(a);
    art?.dispose();
  });
});

describe('the sky turned to the sun', () => {
  it('stands the bake\'s painted sunset where the light comes from', () => {
    for (const [tx, tz] of [[-0.82, 0.38], [1, 0], [0, -1], [-0.3, -0.9]]) {
      const r = domeYawForSun(tx, tz);
      expect(r).toBeGreaterThanOrEqual(0); expect(r).toBeLessThan(2 * Math.PI);
      // the azimuth the bake's sun column ends at: −2πu − r, against the target's
      const phi = -2 * Math.PI * BAKE_SUN_U - r, want = Math.atan2(tz, tx);
      const diff = Math.atan2(Math.sin(phi - want), Math.cos(phi - want));
      expect(Math.abs(diff)).toBeLessThan(1e-9);
    }
  });
});

describe('the sea', () => {
  it('the geometry: the deep plane, a ramp under the sand edge, the swash sheet over the sand, all facing up', () => {
    const g = seaGeometry({ westX: -700, shoreX: -150, minZ: -500, maxZ: 400, seaY: -0.4, sandY: -0.02 });
    expect(g.positions.length / 3).toBe(8);
    expect(g.indices.length).toBe(18);
    const xs = new Set<number>(), ys: number[] = [];
    for (let i = 0; i < g.positions.length; i += 3) { xs.add(g.positions[i]); ys.push(g.positions[i + 1]); }
    expect([...xs].sort((a, b) => a - b)).toEqual([-700, -150.6, -150, -150 + SWASH_SHEET.reach]);
    expect(Math.max(...ys)).toBeCloseTo(-0.02 + SWASH_SHEET.lift, 6);
    // each triangle winds as Babylon's own ground does (the side the camera sees from above)
    const ground = MeshBuilder.CreateGround('w', { width: 2, height: 2 }, new Scene(new NullEngine()));
    const gp = ground.getVerticesData('position')!, gi = ground.getIndices()!;
    const side = (pos: ArrayLike<number>, idx: ArrayLike<number>, t: number) => {
      const p = (k: number) => new Vector3(pos[idx[t + k] * 3], pos[idx[t + k] * 3 + 1], pos[idx[t + k] * 3 + 2]);
      return Math.sign(Vector3.Cross(p(1).subtract(p(0)), p(2).subtract(p(0))).y);
    };
    const want = side(gp, gi, 0);
    for (let t = 0; t < g.indices.length; t += 3) expect(side(g.positions, g.indices, t), `triangle ${t / 3}`).toBe(want);
  });

  it('the swash runs up and drains within each breaker, never past its reach', () => {
    let max = 0, zeros = 0;
    for (let t = 0; t < 8.5; t += 0.05) { const r = swashReach(t, 0, 5.5, 8.5); max = Math.max(max, r); if (r < 0.01) zeros++; expect(r).toBeGreaterThanOrEqual(0); expect(r).toBeLessThanOrEqual(5.5 + 1e-9); }
    expect(max).toBeGreaterThan(5.3);
    expect(zeros).toBeGreaterThan(0);
  });
});

describe('the beach dressing and the locals stay off every walk', () => {
  it('every piece stands outside the walkable rectangle, off the jetty, on dry sand', async () => {
    const { dressingPlan, FOOT, planCounts } = await import('./veniceDressing');
    const { v1Area } = await import('./hubWorld');
    const a = v1Area(), plan = dressingPlan();
    const c = planCounts(plan);
    expect(c.tower).toBe(2); expect(c.parasol).toBeGreaterThan(20); expect(c.rack).toBe(4); expect(c.bin).toBe(4); expect(c.cart).toBe(2);
    for (const p of plan) {
      const f = FOOT[p.piece];
      const outside = p.x + f < a.minX || p.x - f > a.maxX || p.z + f < a.minZ || p.z - f > a.maxZ;
      expect(outside, `${p.piece} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`).toBe(true);
      if (p.x < a.minX) { expect(p.x - f, `${p.piece} on the wet sand`).toBeGreaterThan(-140); expect(Math.abs(p.z + 69), `${p.piece} on the jetty`).toBeGreaterThan(6); }
    }
  });

  it('the strollers and the skater keep outside the walkable rectangle; the cyclist rides the jogger\'s bike path', async () => {
    const { localLanes, laneAt } = await import('./veniceLocals');
    const { joggerPath } = await import('./courtLife');
    const { v1Area } = await import('./hubWorld');
    const a = v1Area(), L = localLanes();
    for (const s of L.strollers) expect(s.x).toBeLessThan(a.minX - 25);
    expect(L.skater.x).toBeGreaterThan(a.maxX + 2);
    expect(Math.abs(L.cyclist.x - joggerPath().x)).toBeLessThan(2.5);
    // back and forth: the lane's ends are reached and never passed
    const l = L.strollers[0];
    let lo = Infinity, hi = -Infinity;
    for (let t = 0; t < 600; t += 0.5) { const s = laneAt(l, t, 0); lo = Math.min(lo, s.z); hi = Math.max(hi, s.z); }
    expect(lo).toBeGreaterThanOrEqual(Math.min(l.z0, l.z1) - 1e-9); expect(hi).toBeLessThanOrEqual(Math.max(l.z0, l.z1) + 1e-9);
    expect(hi - lo).toBeGreaterThan(Math.abs(l.z1 - l.z0) * 0.95);
  });
});

describe('what a phone pays', () => {
  it('the sea and the beach dressing load no texture and no model: code and vertex colour only', async () => {
    const { readFileSync } = await import('node:fs');
    for (const f of ['lib/adventure/venice/veniceSea.ts', 'lib/adventure/venice/veniceDressing.ts']) {
      const src = readFileSync(f, 'utf8').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '');
      expect(/new (Dynamic)?Texture\(|SceneLoader|ImportMesh|\.glb|\.ktx2/.test(src), f).toBe(false);
      expect((src.match(/new PBRMaterial\(/g) ?? []).length, f).toBe(f.endsWith('veniceSea.ts') ? 1 : 2);   // the dressing and the landing: one each
    }
  });
});

describe('the boat landing in wood', () => {
  it('one mesh for the placeholder\'s one, at the same place and height; off shows the placeholder again', async () => {
    const { mountVenicePier, plankXs } = await import('./veniceDressing');
    const { JETTY, BOAT_STOP } = await import('./coastDoor');
    const xs = plankXs(JETTY.x0, JETTY.x1);
    expect(xs.length).toBeGreaterThan(150);
    expect(Math.max(...xs)).toBeLessThanOrEqual(JETTY.x0); expect(Math.min(...xs)).toBeGreaterThan(JETTY.x1 - 0.3);
    const scene = new Scene(new NullEngine());
    const p = mountVenicePier(scene, null, JETTY, BOAT_STOP.z);
    p.mesh.computeWorldMatrix(true); p.mesh.refreshBoundingInfo();
    const b = p.mesh.getBoundingInfo().boundingBox;
    expect(scene.meshes.length).toBe(1);
    expect(b.maximumWorld.x).toBeLessThan(JETTY.x0 + 1.2);   // never inside the rim (x −110): only the head lamp stands at the rim
    p.dispose();
    expect(scene.meshes.length).toBe(0);
  });
});
