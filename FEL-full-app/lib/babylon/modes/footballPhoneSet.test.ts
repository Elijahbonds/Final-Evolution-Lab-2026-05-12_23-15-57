import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { FreeCamera, HemisphericLight, Mesh, MeshBuilder, NullEngine, PBRMaterial, Color3, Scene, TransformNode, Vector3 } from '@babylonjs/core';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { FOOTBALL_PHONE_SET, footballSetPieces, markFootballMovers, mountFootballPhoneSet } from './footballPhoneSet';
import { movesByConstruction } from '../scene/ShadowCache';
import { mountStructures } from '../visual/venueStructureBuild';

// football-perf: the phone row (221 draws, 62 active meshes) holds because the still set is a few meshes and no mark re-bakes the shadows.
let engine: NullEngine | null = null;
function world(tier: string): Scene {
  engine = new NullEngine(); const s = new Scene(engine); s.metadata = { felTier: tier };
  new FreeCamera('c', new Vector3(0, 4, -8), s); new HemisphericLight('l', Vector3.Up(), s); return s;
}
afterEach(() => { engine?.dispose(); engine = null; setFeelUser(false); });
const paint = (s: Scene, hex: string): PBRMaterial => { const m = new PBRMaterial('grey', s); m.albedoColor = Color3.FromHexString(hex); m.metallic = 0; return m; };

/** The gridiron's pieces by name, as VenueKit, FootballFx, VenueProps and the mode build them. */
function gridiron(s: Scene): { root: TransformNode; lanes: Mesh[] } {
  const root = new TransformNode('venue', s);
  mountStructures(s, ['gridiron'], { parent: root });
  for (const n of ['wall_north', 'wall_south', 'wall_east', 'wall_west', 'venue_apron', 'court_tower_mast_0', 'court_tower_mast_1', 'court_pylon_0', 'court_pylon_1']) MeshBuilder.CreateBox(n, {}, s).material = paint(s, '#445566');
  for (const n of ['tent', 'barrier', 'lightPost']) {   // three kit files, each its own copy of the kit's grey
    const m = MeshBuilder.CreateBox(n, {}, s); m.material = paint(s, '#8a8a8a'); m.thinInstanceSetBuffer('matrix', new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 3, 0, 9, 1]), 16, true);
  }
  const lanes = ['fb_ramps_merged', 'fb_benches_merged'].map((n) => { const m = MeshBuilder.CreateBox(n, {}, s); m.material = paint(s, '#2e7d3a'); return m; });
  for (const n of ['flood_-19_0', 'coin', 'aim_shaft', 'aim_head', 'ring_#ff2d78', 'kick_ball']) MeshBuilder.CreateBox(n, {}, s).material = paint(s, '#ffffff');
  return { root, lanes };
}
const shownMeshes = (s: Scene): string[] => { const a = s.getActiveMeshes(); return a.data.slice(0, a.length).map((m) => m.name); };

describe('football on a phone: the still set merged (perf.footballPhoneSet)', () => {
  it('ships on', () => { expect(FOOTBALL_PHONE_SET).toBe(1); });

  it('the set draws as a few meshes, and the marks draw themselves', async () => {
    const s = world('mobile'), { root, lanes } = gridiron(s);
    for (const m of s.meshes) m.alwaysSelectAsActiveMesh = true;
    s.render(); const before = shownMeshes(s).length;
    const h = mountFootballPhoneSet(s, root, () => lanes, Promise.resolve())!;
    for (let i = 0; i < 200 && (!h.stats().batches || h.stats().on < h.stats().batches); i++) { s.render(); await new Promise((r) => setTimeout(r, 20)); }
    s.render();
    const st = h.stats(), after = shownMeshes(s);
    expect(st.batches).toBeGreaterThan(0);
    expect(st.on, st.why.join(' ; ')).toBe(st.batches);
    expect(st.pieces).toBeGreaterThan(20);
    expect(after.length).toBeLessThanOrEqual(before - st.pieces + st.batches);
    expect(st.batches).toBeLessThanOrEqual(6);
    for (const n of ['flood_-19_0', 'coin', 'aim_shaft', 'ring_#ff2d78', 'kick_ball']) expect(after).toContain(n);
    // the kit's grey is one draw, not one a file
    expect(st.looks).toBeLessThanOrEqual(st.pieces - 8);
    h.dispose(); s.render(); expect(shownMeshes(s).length).toBe(before);
  }, 30_000);

  it('the marks and balls are shadow movers from the start (else a catch re-bakes the stadium: 120 shadow draws in a frame)', async () => {
    const s = world('mobile'), { root, lanes } = gridiron(s);
    const marks = ['coin', 'aim_shaft', 'aim_head', 'ring_#ff2d78', 'kick_ball'].map((n) => s.getMeshByName(n)!);
    const lamp = MeshBuilder.CreatePlane('flood_19_30', {}, s); lamp.billboardMode = Mesh.BILLBOARDMODE_ALL;   // play-fixes: a lamp face turns with the camera (its first turn re-baked the stadium)
    expect(marks.some((m) => movesByConstruction(m as never))).toBe(false); expect(movesByConstruction(lamp as never)).toBe(false);
    mountFootballPhoneSet(s, root, () => lanes, null);
    expect(marks.every((m) => movesByConstruction(m as never))).toBe(true); expect(movesByConstruction(lamp as never)).toBe(true);
    const late = MeshBuilder.CreateSphere('fumble_ball', {}, s);
    await new Promise((r) => setTimeout(r, 30));   // Babylon tells its observers a task later
    expect(movesByConstruction(late as never)).toBe(true);
    expect(markFootballMovers(s)).toBe(7);   // five marks, the late ball and the lamp face
  });

  it('desktop and the knob at 0 mount nothing', () => {
    const d = world('desktop'), g = gridiron(d);
    expect(mountFootballPhoneSet(d, g.root, () => g.lanes, null)).toBeNull();
    d.metadata = { felTier: 'mobile' };
    setFeelUser(true); setFeelSession(null); setFeelOverride('perf.footballPhoneSet', 0);
    expect(mountFootballPhoneSet(d, g.root, () => g.lanes, null)).toBeNull();
    setFeelOverride('perf.footballPhoneSet', 1);
  });

  it('the floodlights and the marks are never candidates', () => {
    const s = world('mobile'), { root, lanes } = gridiron(s);
    const names = footballSetPieces(s, root, lanes).map((m) => m.name);
    expect(names.some((n) => /^(flood_|coin|aim_|ring_|kick_ball)/.test(n))).toBe(false);
    expect(names).toEqual(expect.arrayContaining(['wall_north', 'court_pylon_0', 'tent', 'fb_ramps_merged']));
  });

  it('the mode mounts it after the first drive is laid, with the venue dressing, and drops it before its pieces', () => {
    const src = fs.readFileSync(path.join(__dirname, 'FootballRushMode.ts'), 'utf8');
    const mount = src.indexOf('phoneSet = mountFootballPhoneSet('), drive = src.indexOf("newDrive(ctx, 'TAKE THE FIELD')");
    expect(drive).toBeGreaterThan(0); expect(mount).toBeGreaterThan(drive);
    expect(src.slice(mount, mount + 200)).toContain('mountDressing()');
    const drop = src.lastIndexOf('phoneSet?.dispose()'); expect(drop).toBeGreaterThan(mount); expect(drop).toBeLessThan(src.lastIndexOf('courtFx?.dispose()'));
  });
});
