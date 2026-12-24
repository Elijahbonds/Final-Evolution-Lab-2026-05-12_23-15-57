import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { Color3, FreeCamera, HemisphericLight, Mesh, MeshBuilder, NullEngine, ParticleSystem, PBRMaterial, Scene, TransformNode, Vector3 } from '@babylonjs/core';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { DUNK_PHONE_SET, markDunkCornerProp, FIELD_PHONE_SET, FIELD_SETS, fieldSetFor, fieldSetPieces, mountCoveredSky, mountFieldPhoneFx, mountFieldPhoneSet, noteFieldVenue } from './fieldPhoneSet';
import { FIELD_PHONE_CEILING, FIELD_PHONE_FX, GOLF_PHONE_FX } from './fieldPhoneFx';
import { particleBudget, phoneModeCeiling } from '../visual/ParticleBudget';
import { movesByConstruction } from '../scene/ShadowCache';
import { mountStructures } from '../visual/venueStructureBuild';
import budget from '../config/mobileBudget.json';

// field-perf: the field modes' phone rows hold because each one's still set is a few meshes and no ball or mark re-draws the shadows.
// A mode taken off the table, a renamed ball or a lost mount fails here, headless.
let engine: NullEngine | null = null;
function world(tier = 'mobile'): Scene {
  engine = new NullEngine(); const s = new Scene(engine); s.metadata = { felTier: tier };
  new FreeCamera('c', new Vector3(0, 4, -8), s); new HemisphericLight('l', Vector3.Up(), s); return s;
}
const knob = (v: number): void => { setFeelUser(true); setFeelSession(null); setFeelOverride('perf.fieldPhoneSet', v); };
afterEach(() => { engine?.dispose(); engine = null; setFeelOverride('perf.fieldPhoneSet', FIELD_PHONE_SET); setFeelUser(false); });
const paint = (s: Scene, hex: string): PBRMaterial => { const m = new PBRMaterial('kit', s); m.albedoColor = Color3.FromHexString(hex); m.metallic = 0; return m; };
const box = (s: Scene, name: string, hex = '#8a8a8a', parent: TransformNode | null = null): Mesh => { const m = MeshBuilder.CreateBox(name, {}, s); m.material = paint(s, hex); m.parent = parent; return m; };
const moves = (m: unknown): boolean => movesByConstruction(m as never);

/** Each mode of the table: the venue it notes, the built structures round it (the real ones), its own still pieces, what moves in it as
 *  the modes name it, and the fewest pieces its merge must take off the camera's list (what the phone row needs of it, or more). */
interface Case { venue: string; built: string[]; still: string[]; moving: string[]; saves: number }
const CASES: Record<string, Case> = {
  soccer: { venue: 'penalty', built: ['stadium'], still: ['penalty_spot', 'lpost_0', 'lpost_1'], moving: ['sball', 'meshy_ball-soccer_Mesh_0'], saves: 4 },
  tennis: { venue: 'tennis', built: ['venice-court'], still: ['court_net_post', 'court_net_tape', 'court_ad_back_far', 'court_ad_back_left', 'stand_0_front'], moving: ['ball', 'ring_#22d3ee', 'recover_mark'], saves: 8 },
  tiebreak: { venue: 'tennis', built: ['venice-court'], still: ['court_net_post', 'court_net_tape', 'court_ad_back_far', 'court_ad_back_left', 'stand_0_front'], moving: ['ball', 'ring_#22d3ee', 'recover_mark'], saves: 8 },
  baseball: { venue: 'derby', built: ['ballpark'], still: ['plate', 'mound', 'ofwall_-20', 'ofwall_0', 'ofwall_20', 'foulpole'], moving: ['baseball_ball'], saves: 8 },
  aeroaces: { venue: 'aeroaces', built: [], still: Array.from({ length: 14 }, (_, i) => `aero_${i % 2 ? 'cap' : 'mesa'}_${i}`), moving: ['toy_player_body_Mesh_0', 'balloon_red', 'banana', '__banana', 'missile_body', 'mine_core', 'shield_you'], saves: 12 },
  who_scene_it: { venue: 'tennis', built: ['venice-court'], still: ['wsi_podium_base_0', 'wsi_podium_base_1'], moving: ['ring_#22d3ee'], saves: 8 },
  golf: { venue: 'golf_loop', built: [], still: [], moving: ['gball', 'aim_shaft', 'aim_dot', 'aim_landing', 'pinFlag', 'gp_fan_blades'], saves: 0 },
  derby: { venue: 'derby', built: ['ballpark'], still: ['plate', 'mound', 'stand_0_44_front', 'stand_0_44_back'], moving: ['bball', 'derby_cue'], saves: 8 },
  dunk: { venue: 'basketball_dunk', built: [], still: ['jt_top', 'jt_front', 'jt_steel'], moving: ['dunk_takeoff_mark'], saves: 2 },
  volleyball: { venue: 'volleyball', built: [], still: [], moving: ['ball', 'meshy_ball-volley_Mesh_0', 'ring_#22d3ee'], saves: 0 },
};
function stage(s: Scene, id: string): TransformNode {
  const c = CASES[id], root = new TransformNode(`nexus_${c.venue}`, s);
  noteFieldVenue(s, c.venue, root, () => Promise.resolve());
  if (c.built.length) mountStructures(s, c.built, { parent: root });
  for (const n of c.still) box(s, n, '#c8c8c8', root);
  for (const n of ['tent', 'barrier']) box(s, n).thinInstanceSetBuffer('matrix', new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 3, 0, 9, 1]), 16, true);
  for (const n of [...c.moving, 'lhead_0', 'flood_0', 'player_ring', 'fel_decal_scuff']) box(s, n, '#ffffff', root);
  for (const m of s.meshes) m.alwaysSelectAsActiveMesh = true;
  return root;
}
const shown = (s: Scene): string[] => { const a = s.getActiveMeshes(); return a.data.slice(0, a.length).map((m) => m.name); };

describe('the field modes on a phone: the still set merged, the marks counted as moving (perf.fieldPhoneSet)', () => {
  it('ships on, for these modes, and each has a phone row it is held to', () => {
    expect(FIELD_PHONE_SET).toBe(1);
    expect(Object.keys(FIELD_SETS).sort()).toEqual(Object.keys(CASES).sort());
    expect(Object.entries(FIELD_SETS).filter(([, f]) => f.merge).map(([k]) => k).sort()).toEqual(['aeroaces', 'baseball', 'derby', 'dunk', 'soccer', 'tennis', 'tiebreak', 'who_scene_it']);
    for (const k of Object.keys(FIELD_SETS)) expect(Object.keys(budget.modes)).toContain(k === 'soccer' ? 'penalty' : k);
  });

  it.each(Object.keys(CASES))('%s: the set is a few meshes, what moves draws itself and is a shadow mover from the start', async (id) => {
    const s = world(); knob(1); stage(s, id);
    const c = CASES[id];
    s.render(); const before = shown(s).length;
    expect(c.moving.some((n) => moves(s.getMeshByName(n)))).toBe(false);
    const h = mountFieldPhoneSet(s, id)!;
    expect(c.moving.filter((n) => !moves(s.getMeshByName(n)))).toEqual([]);
    const late = box(s, c.moving[0]);
    for (let i = 0; i < 200 && (i < 3 || h.stats().on < h.stats().batches || (c.saves > 0 && !h.stats().batches)); i++) { s.render(); await new Promise((r) => setTimeout(r, 10)); }
    expect(moves(late)).toBe(true); late.dispose();
    s.render();
    const st = h.stats(), after = shown(s);
    expect(st.on, st.why.join(' ; ')).toBe(st.batches);
    expect(before - after.length).toBeGreaterThanOrEqual(c.saves);
    if (!c.saves) expect(st.batches).toBe(0);
    for (const n of [...c.moving, 'lhead_0', 'flood_0', 'player_ring', 'fel_decal_scuff']) expect(after).toContain(n);
    h.dispose(); s.render(); expect(shown(s).length).toBe(before);
  }, 30_000);

  it('the quiz: a hidden venue is merged ahead and swaps in with its first frame, apart from the one it replaces', async () => {
    const s = world(); knob(1); const a = stage(s, 'who_scene_it');
    const b = new TransformNode('nexus_b', s); noteFieldVenue(s, 'b', b, () => null);
    for (let i = 0; i < 6; i++) box(s, `piece_${i}`, '#336699', b).alwaysSelectAsActiveMesh = true;
    b.setEnabled(false);
    const h = mountFieldPhoneSet(s, 'who_scene_it')!;
    for (let i = 0; i < 60; i++) { s.render(); await new Promise((r) => setTimeout(r, 5)); }
    expect(shown(s).filter((n) => /^(piece_|vs_)/.test(n))).toEqual([]);
    expect(h.stats().why.some((w) => /not shown \(piece_/.test(w))).toBe(true);
    a.setEnabled(false); b.setEnabled(true); s.render();   // the very next frame
    expect(shown(s).filter((n) => /^(piece_|vs_)/.test(n))).toEqual([]);
    a.setEnabled(true); b.setEnabled(false); s.render();
    expect(shown(s).filter((n) => /^(piece_|vs_)/.test(n))).toEqual([]);
    h.dispose();
  }, 30_000);

  it('the Dunk has a knob of its own and waits for the dressing its READY card asks for later', async () => {
    const s = world(); knob(1); setFeelOverride('perf.dunkPhoneSet', 0);
    const root = new TransformNode('nexus_basketball_dunk', s); let dressed!: () => void;
    noteFieldVenue(s, 'basketball_dunk', root, () => null, new Promise<void>((r) => { dressed = r; }));
    for (const n of ['jt_top', 'jt_front', 'jt_steel']) box(s, n, '#c8c8c8', root);
    expect(mountFieldPhoneSet(s, 'dunk')).toBeNull();
    setFeelOverride('perf.dunkPhoneSet', DUNK_PHONE_SET);
    const h = mountFieldPhoneSet(s, 'dunk')!;
    for (let i = 0; i < 5; i++) { s.render(); await new Promise((r) => setTimeout(r, 5)); }
    expect(h.stats().pieces).toBe(0);
    box(s, 'late_piece', '#c8c8c8', root); box(s, 'vb_palm_0', '#c8c8c8', root); dressed();   // (a palm keeps drawing itself: its merged copy did not match, 27,000 px of a phone frame)
    for (let i = 0; i < 100 && !h.stats().pieces; i++) await new Promise((r) => setTimeout(r, 5));
    const corner = new TransformNode('dunk_tent', s), part = box(s, 'tent(Clone)_primitive1', '#c8c8c8', corner);
    markDunkCornerProp(s, corner); expect(moves(part)).toBe(true);
    const bus = new TransformNode('dunk_hoopbus', s), off = box(s, 'Mesh_0', '#c8c8c8', bus);
    setFeelOverride('perf.dunkPhoneSet', 0); markDunkCornerProp(s, bus); expect(moves(off)).toBe(false); setFeelOverride('perf.dunkPhoneSet', DUNK_PHONE_SET);
    expect(h.stats().pieces).toBe(4);   // one merge, with what the dressing brought
    h.dispose();
  }, 30_000);

  it('desktop, the knob at 0, another mode and the real soccer mount nothing', () => {
    const d = world('desktop'); knob(1); stage(d, 'tennis');
    expect(mountFieldPhoneSet(d, 'tennis')).toBeNull();
    d.metadata = { felTier: 'mobile' };
    expect(mountFieldPhoneSet(d, 'football')).toBeNull();
    expect(fieldSetFor(d, 'soccer')).toBeNull();   // the match reports `soccer` too, and stands in another venue
    knob(0); expect(mountFieldPhoneSet(d, 'tennis')).toBeNull();
  });

  it('the lamps, the decals, the player marks and what moves are never candidates', () => {
    const s = world(); stage(s, 'baseball');
    const names = fieldSetPieces(s, FIELD_SETS.baseball).map((m) => m.name);
    expect(names.some((n) => /^(lhead|flood_|fel_decal|player_|baseball_ball)/.test(n))).toBe(false);
    expect(names).toEqual(expect.arrayContaining(['ofwall_0', 'tent', 'mound']));
  });

  it('the harness mounts it after load and drops it before the mode; every venue is noted; the balls are still called this', () => {
    const read = (f: string): string => fs.readFileSync(path.join(__dirname, f), 'utf8');
    const h = read('../core/ModeHarness.ts'), load = h.indexOf('await def.load(ctx);'), mount = h.indexOf('fieldSet = mountFieldPhoneSet(scene, def.modeId)');
    expect(load).toBeGreaterThan(0); expect(mount).toBeGreaterThan(load); expect(h.slice(load, mount)).not.toContain('await prewarmScene');
    expect(h.lastIndexOf('fieldSet?.dispose()')).toBeLessThan(h.lastIndexOf('def.dispose?.()')); expect(h.lastIndexOf('fieldSet?.dispose()')).toBeGreaterThan(mount);
    expect(read('../core/NexusVenue.ts')).toContain('noteFieldVenue(ctx.scene, modeId, built.root, () => dressing, late)');
    expect(read('../racing/aeroWorlds.ts')).toContain("noteFieldVenue(scene, 'aeroaces', root, () => dressed)");
    for (const [f, names] of [['precisionModes.ts', ["'gball'", "'bball'", "'sball'", "'derby_cue'", "'gp_fan_blades'"]], ['DunkMode.ts', ["'dunk_takeoff_mark'", 'markDunkCornerProp(scene, r)', 'markDunkCornerProp(scene, root)']], ['../hoops/JudgesTable.ts', ["'jt_top'", "'jt_front'", "'jt_steel'"]], ['NetSportMode.ts', ["'ball'", "'recover_mark'"]], ['BaseballInningsMode.ts', ["'baseball_ball'"]],
      ['../racing/aeroPickups.ts', ["'banana'", "'missile_body'", "'mine_core'", '`balloon_${kind}`']]] as const) for (const n of names) expect(read(f), f).toContain(n);
  });
});

describe('the particle cut the owner chooses (perf.golfPhoneFx, perf.fieldPhoneFx)', () => {
  const fx = (v: number): void => { setFeelUser(true); setFeelSession(null); setFeelOverride('perf.fieldPhoneFx', v); setFeelOverride('perf.golfPhoneFx', v); };
  afterEach(() => { setFeelOverride('perf.fieldPhoneFx', FIELD_PHONE_FX); setFeelOverride('perf.golfPhoneFx', GOLF_PHONE_FX); });
  it('ships off, and off it changes no ceiling and mutes nothing', () => {
    expect([FIELD_PHONE_FX, GOLF_PHONE_FX]).toEqual([0, 0]); fx(0);
    const s = world();
    for (const id of Object.keys(FIELD_PHONE_CEILING)) { s.metadata = { felTier: 'mobile', felModeId: id }; expect(phoneModeCeiling(s)).toBeNull(); expect(mountFieldPhoneFx(s, id)).toBeNull(); }
  });
  it('on, each ceiling is at or under its phone row, on the phone only; a row of 0 holds no steady stream', () => {
    fx(1); const s = world();
    for (const [id, c] of Object.entries(FIELD_PHONE_CEILING)) {
      expect(c).toBeLessThanOrEqual((budget.modes as Record<string, { budget: { particles: number } }>)[id].budget.particles);
      s.metadata = { felTier: 'mobile', felModeId: id }; expect(particleBudget(s)).toBe(c);
      s.metadata = { felTier: 'desktop', felModeId: id }; expect(phoneModeCeiling(s)).toBeNull(); expect(mountFieldPhoneFx(s, id)).toBeNull();
    }
    s.metadata = { felTier: 'mobile', felModeId: 'golf' };
    const trail = new ParticleSystem('fx_ball_trail', 10, s); trail.emitRate = 55;
    const h = mountFieldPhoneFx(s, 'golf')!; s.render(); expect(trail.emitRate).toBe(0);
    trail.emitRate = 55; h.dispose(); s.render(); expect(trail.emitRate).toBe(55);
    expect(mountFieldPhoneFx(s, 'tiebreak')).toBeNull();   // its row holds some: trimmed, not muted
  });
});

describe('the sky behind the sky (mountCoveredSky)', () => {
  it('hides the backdrop dome only while the camera stands inside a shown, opaque venue sky', async () => {
    const eng = new NullEngine(), s = new Scene(eng), cam = new FreeCamera('c', new Vector3(0, 2, 0), s);
    const paint = (n: string): PBRMaterial => new PBRMaterial(n, s);
    const dome = MeshBuilder.CreateSphere('bk_dome', { diameter: 560, sideOrientation: Mesh.BACKSIDE }, s); dome.material = paint('d');
    const h = mountCoveredSky(s);
    s.render(); expect(dome.isVisible).toBe(true);   // no venue sky yet
    const sky = MeshBuilder.CreateSphere('nexus_sky', { diameter: 400, sideOrientation: Mesh.BACKSIDE }, s); sky.material = paint('k');
    for (let i = 0; i < 40 && dome.isVisible; i++) { s.render(); await new Promise((r) => setTimeout(r, 5)); }
    expect(dome.isVisible).toBe(false);
    for (const [name, off, on] of [
      ['held for the picture check', () => h.hold(true), () => h.hold(false)],
      ['the venue put away', () => sky.setEnabled(false), () => sky.setEnabled(true)],
      ['a fading sky', () => { sky.visibility = 0.5; }, () => { sky.visibility = 1; }],
      ['the camera outside it', () => { cam.position.x = 260; }, () => { cam.position.x = 0; }],
    ] as Array<[string, () => void, () => void]>) {
      off(); s.render(); s.render(); expect(dome.isVisible, name).toBe(true);
      on(); s.render(); s.render(); expect(dome.isVisible, name).toBe(false);
    }
    h.dispose(); expect(dome.isVisible).toBe(true); eng.dispose();
  });
});
