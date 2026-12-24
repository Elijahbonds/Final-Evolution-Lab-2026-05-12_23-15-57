// lane/one-look-c: the ballpark's field under the painted diamond, the net, Penalty's melted scan.
import { describe, expect, it } from 'vitest';
import { Color3, MeshBuilder, NullEngine, PBRMaterial, Scene, Texture, TransformNode, VertexBuffer } from '@babylonjs/core';
import { MELTED_SCANS, NET, ROUGH_GRASS, STAGE_FIELDS, hideMeltedScan, netAt, sinkStageField } from './oneLookField';
import { DAY_SEATS, DAY_SIGN, mountOneSurfaces, oneSurfaceAt, oneSurfaceKind } from './oneLookSurfaces';

const stage = (scene: Scene): { root: TransformNode; ys(): number[] } => {
  const root = new TransformNode('venue_ballpark', scene), m = MeshBuilder.CreateGround('field', { width: 10, height: 10, updatable: true }, scene);
  m.parent = root;
  // a sloping field corner by corner, then a seat row and something outside the park
  m.setVerticesData(VertexBuffer.PositionKind, [0, -0.8, -20, 5, 0.1, 6, -20, 1.0, 40, 40, 5.6, 40, -2, 1.5, 37.6], true);
  m.setIndices([0, 1, 2]);
  return { root, ys: () => { const p = m.getVerticesData(VertexBuffer.PositionKind)!; return [p[1], p[4], p[7], p[10], p[13]]; } };
};

describe('the ballpark', () => {
  it('puts the scan’s own field under the painted one and leaves the seats', () => {
    const e = new NullEngine(), s = new Scene(e), g = stage(s);
    expect(sinkStageField(g.root, 'ballpark')).toBe(4);
    const y = g.ys(); for (const v of y.slice(0, 3)) expect(v).toBeCloseTo(-0.3, 4);
    expect(y[3]).toBeCloseTo(5.6, 4); expect(y[4]).toBeCloseTo(-0.3, 4);   // the seats stay, a loose shard inside the wall goes
    s.dispose(); e.dispose();
  });
  it('touches no other stage model', () => {
    const e = new NullEngine(), s = new Scene(e), g = stage(s), was = g.ys();
    expect(sinkStageField(g.root, 'dojo')).toBe(0); expect(g.ys()).toEqual(was); expect(Object.keys(STAGE_FIELDS)).toEqual(['ballpark', 'stadium']);
    s.dispose(); e.dispose();
  });
  it('its flat green wall is padded: a seam round each pad, soft between', () => {
    for (const mesh of ['park_wall', 'ofwall_-20', 'park_tier_0']) expect(oneSurfaceKind({ mesh, material: 'm_#24503a_1_1', rgb: [0.14, 0.31, 0.23], flat: true })).toBe('pads');
    expect(oneSurfaceAt('pads', 0.002, 0.5)).toBeLessThan(0.15); expect(oneSurfaceAt('pads', 0.5, 0.5)).toBeGreaterThan(0.4);
    expect(oneSurfaceKind({ mesh: 'wall_nexus', material: 'wallMat', rgb: [0.1, 0.1, 0.1], flat: false })).toBe('plaster');
  });
});

describe('the net', () => {
  it('is a white tape over dark cords with air between', () => {
    expect(netAt(20, NET.h - 8)).toEqual([246, 246, 240, 255]);
    expect(netAt(0, 60)[3]).toBeGreaterThan(200); expect(netAt(8, 60)[3]).toBeLessThan(40);
    let a = 0; for (let y = 8; y < 100; y++) for (let x = 0; x < NET.w; x++) a += netAt(x, y)[3] / 255;
    expect(a / (92 * NET.w)).toBeLessThan(0.35);   // no more cover than the milky sheet it replaces
  });
});

describe('in the scene', () => {
  const paint = (s: Scene, name: string): PBRMaterial => { const m = new PBRMaterial(name, s); m.metallic = 0; return m; };
  it('a net is netted, a sign keeps its words in the sun, a painted crowd is not greyed out; dispose puts all of it back', () => {
    const e = new NullEngine(), s = new Scene(e);
    const net = MeshBuilder.CreateBox('net', { width: 9, height: 1, depth: 0.05 }, s), nm = paint(s, 'netMat'); nm.alpha = 0.35; net.material = nm;
    const board = MeshBuilder.CreateBox('vs_board', { width: 8, height: 3, depth: 0.2 }, s), bm = paint(s, 'vs_board_0_m'), st = new Texture(null, s); st.name = 'fel_sign_FEL';
    bm.emissiveTexture = st; bm.emissiveColor = Color3.White(); bm.albedoColor = new Color3(0.2, 0.2, 0.2); board.material = bm;
    const wall = MeshBuilder.CreatePlane('wall_north', { size: 10 }, s), wm = paint(s, 'wall_mat_north'), wt = new Texture(null, s); wm.emissiveTexture = wt; wm.albedoTexture = wt; wm.emissiveColor = new Color3(0.35, 0.35, 0.35); wall.material = wm;
    const h = mountOneSurfaces(s, 0, true);
    expect(nm.albedoTexture?.name).toBe('fel_one_net'); expect([nm.useAlphaFromAlbedoTexture, nm.alpha]).toEqual([true, 1]);
    const p = net.getVerticesData(VertexBuffer.PositionKind)!, uv = net.getVerticesData(VertexBuffer.UVKind)!;
    for (let i = 0; i < p.length / 3; i++) expect(uv[i * 2 + 1]).toBe(p[i * 3 + 1] > 0 ? 1 : 0);   // the tape is the top of every face
    expect(bm.emissiveColor.r).toBeCloseTo(DAY_SIGN.words); expect(bm.albedoColor.r).toBeCloseTo(0.2 * DAY_SIGN.face); expect(h.dressed.has('vs_board_0_m')).toBe(false);
    expect(wm.emissiveColor.r).toBeCloseTo(0.35 * DAY_SEATS);
    h.dispose();
    expect([nm.albedoTexture, nm.useAlphaFromAlbedoTexture, nm.alpha, bm.emissiveColor.r, bm.albedoColor.r, wm.emissiveColor.r]).toEqual([null, false, 0.35, 1, 0.2, 0.35]);
    s.dispose(); e.dispose();
  });
  it('Penalty’s melted scan stops being drawn and stays in the scene; no other scan is touched', () => {
    const e = new NullEngine(), s = new Scene(e), root = new TransformNode('nexus_venue_map_soccer-stadium', s), m = MeshBuilder.CreateBox('Mesh', { size: 2 }, s); m.parent = root;
    const g = MeshBuilder.CreateGround('venue_ground', { width: 44, height: 58 }, s); g.isVisible = false;
    expect(hideMeltedScan(root, 'baseball-park')).toBe(0); expect([m.isVisible, g.isVisible]).toEqual([true, false]);
    expect(hideMeltedScan(root, 'soccer-stadium')).toBe(1); expect([m.isVisible, m.isEnabled(), m.isDisposed()]).toEqual([false, true, false]);
    expect([g.isVisible, g.position.y, g.material?.name]).toEqual([true, ROUGH_GRASS.y, 'one_rough_grass']); expect(g.scaling.x).toBeCloseTo(ROUGH_GRASS.wide);   // the rough grass round the pitch, under its paint
    expect([...MELTED_SCANS]).toEqual(['soccer-stadium']);
    s.dispose(); e.dispose();
  });
});
