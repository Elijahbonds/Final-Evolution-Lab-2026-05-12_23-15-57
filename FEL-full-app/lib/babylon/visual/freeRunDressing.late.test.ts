// quality pass 30, plan item #55 (late dressing), the Free Run pilot: the dressing built in slices after READY is, once whole,
// the dressing the one call builds; nothing of it is drawn before it is whole; a stop at any point leaves nothing behind.
// Headless (NullEngine): geometry, names, flags and counts. Nothing here says how it LOOKS as it lands.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FreeCamera, NullEngine, PBRMaterial, Scene, Vector3, VertexBuffer, type AbstractMesh } from '@babylonjs/core';
import { FREERUN_TRACKS } from '../nexus/freeRunTracks';
import { trackPieces } from '../modes/freeRunCourse';
import { tierById } from '../core/FreeRunCore';
import { mountFreeRunDressing, mountFreeRunDressingLate } from './freeRunDressing';
import { _resetDressingRecords, dressingRecords } from '../core/lateDressing';
import { liftBlackMaterials, liftBlackMaterialsOf } from '../scene/LightRig';

const DRESS = /^(fr_|neon_sign_|lantern_mast_)/;
const scene = () => { const sc = new Scene(new NullEngine()); new FreeCamera('cam', new Vector3(0, 3, -6), sc); return sc; };
/** A clock that moves 1 ms every time it is read: with a 3 ms budget a frame holds a few steps, never all of them. */
const stepClock = () => { let t = 0; return () => t++; };
const r4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** Everything a draw-call, a triangle count, a shadow pass or a pick could tell apart, per dressing mesh, in scene order. */
function describeDressing(sc: Scene) {
  return (sc.meshes as AbstractMesh[]).filter((m) => DRESS.test(m.name)).map((m) => {
    const pos = m.getVerticesData(VertexBuffer.PositionKind) ?? [];
    let sum = 0; for (let i = 0; i < pos.length; i++) sum += pos[i] * ((i % 7) + 1);
    m.computeWorldMatrix(true);
    const bb = m.getBoundingInfo().boundingBox;
    const mat = m.material as PBRMaterial | null;
    return {
      name: m.name, vertices: m.getTotalVertices(), indices: m.getTotalIndices(), positions: r4(sum),
      world: Array.from(m.getWorldMatrix().m).map(r4), min: bb.minimumWorld.asArray().map(r4), max: bb.maximumWorld.asArray().map(r4),
      visible: m.isVisible, enabled: m.isEnabled(), visibility: m.visibility, pickable: m.isPickable, receives: m.receiveShadows, frozen: m.isWorldMatrixFrozen,
      material: mat?.name ?? null, emissive: mat?.emissiveColor ? mat.emissiveColor.asArray().map(r4) : null,
      albedo: mat && 'albedoColor' in mat && mat.albedoColor ? mat.albedoColor.asArray().map(r4) : null,
    };
  });
}
const dressMaterials = (sc: Scene): string[] => sc.materials.map((m) => m.name).filter((n) => /^(fr_dress_|neon_sign_m_|lantern_mast_m_)/.test(n));
const signTextures = (sc: Scene): string[] => sc.textures.map((t) => t.name).filter((n) => n.startsWith('fr_sign_tex_'));
/** The name every mesh had the moment it joined the scene: the light rig sorts shadow casters from receivers by it, then. */
const namesAtAdd = (sc: Scene): string[] => { const out: string[] = []; sc.onNewMeshAddedObservable.add((m) => out.push(m.name)); return out; };

afterEach(() => { _resetDressingRecords(); vi.restoreAllMocks(); });

describe('the Free Run dressing, built late', () => {
  for (const track of FREERUN_TRACKS) for (const tier of ['desktop', 'mobile']) {
    it(`${track.id} on ${tier}: once whole it is the one-call build, mesh for mesh`, () => {
      vi.spyOn(console, 'info').mockImplementation(() => {});
      const pieces = trackPieces(track, tierById(1));
      const a = scene(), b = scene();
      const addedA = namesAtAdd(a), addedB = namesAtAdd(b);
      const whole = mountFreeRunDressing(a, track.id, pieces, tier);
      liftBlackMaterials(a);   // what the harness does once load() is back
      let landed: AbstractMesh[] | null = null, landings = 0;
      const late = mountFreeRunDressingLate(b, track.id, pieces, tier, {}, { now: stepClock(), budgetMs: 3, onWhole: (ms) => { landed = ms; landings++; liftBlackMaterialsOf(b, ms); } });
      expect(late.late.stats.tasks).toBe(whole.spots + 2);   // the sign pictures, one step a prop, the landing
      let frames = 0;
      while (!late.late.finished) { b.render(); if (++frames > 2000) throw new Error('the queue never ended'); }
      expect(late.late.state).toBe('done');
      expect(frames).toBeGreaterThan(1);                       // really in slices
      expect(describeDressing(b)).toEqual(describeDressing(a));
      expect(describeDressing(b).length).toBe(whole.draws);
      expect(late.draws).toBe(whole.draws); expect(late.spots).toBe(whole.spots);
      expect(dressMaterials(b).sort()).toEqual(dressMaterials(a).sort());   // (a sign's own material is made as the sign is: later in the list, the same set)
      expect(signTextures(b)).toEqual(signTextures(a));
      expect(b.meshes.length).toBe(a.meshes.length); expect(b.materials.length).toBe(a.materials.length); expect(b.textures.length).toBe(a.textures.length);
      // the same meshes joined the scene under the same names (so the rig sorts them the same way), the survivors in the same order
      expect([...addedB].sort()).toEqual([...addedA].sort());
      const survive = (names: string[]) => names.filter((n) => /_merged$|^neon_sign_|^lantern_mast_/.test(n));
      expect(survive(addedB)).toEqual(survive(addedA));
      expect(landings).toBe(1); expect(landed!.map((m) => m.name).sort()).toEqual(describeDressing(b).map((d) => d.name).sort());
      late.dispose(); whole.dispose();
      for (const sc of [a, b]) { expect(describeDressing(sc)).toEqual([]); expect(dressMaterials(sc)).toEqual([]); }
      expect(signTextures(b)).toEqual(signTextures(a));   // (headless only: a sign picture that could not be painted is left by the engine's own constructor, the same in both)
      a.dispose(); b.dispose();
    });
  }

  it('nothing of it is drawn until the frame it lands: every piece made on the way is hidden', () => {
    vi.spyOn(console, 'info').mockImplementation(() => {});
    const track = FREERUN_TRACKS[0], sc = scene();
    const late = mountFreeRunDressingLate(sc, track.id, trackPieces(track, tierById(1)), 'desktop', {}, { now: stepClock(), budgetMs: 3 });
    let sawPieces = 0;
    while (late.late.pending > 1) {
      sc.render();
      if (late.late.finished) break;
      const made = (sc.meshes as AbstractMesh[]).filter((m) => DRESS.test(m.name));
      sawPieces = Math.max(sawPieces, made.length);
      expect(made.filter((m) => m.isEnabled() && m.isVisible)).toEqual([]);
      expect(made.some((m) => /^(fr_dress_|neon_sign_|lantern_mast_)/.test(m.name))).toBe(false);   // no finished mesh, no sign, no bulb yet
      expect(late.draws).toBe(0);
    }
    expect(sawPieces).toBeGreaterThan(8);
    while (!late.late.finished) sc.render();
    const done = (sc.meshes as AbstractMesh[]).filter((m) => DRESS.test(m.name));
    expect(done.length).toBe(late.draws); expect(done.every((m) => m.isVisible && m.isEnabled())).toBe(true);
    sc.dispose();
  });

  it('the slices wait for the gate: not one step while the mode is still loading', () => {
    vi.spyOn(console, 'info').mockImplementation(() => {});
    const track = FREERUN_TRACKS[1], sc = scene();
    let loading = true;
    const before = sc.meshes.length, mats = sc.materials.length;
    const late = mountFreeRunDressingLate(sc, track.id, trackPieces(track, tierById(1)), 'mobile', {}, { now: stepClock(), gate: () => !loading });
    for (let i = 0; i < 5; i++) sc.render();
    expect(late.late.state).toBe('waiting'); expect(sc.meshes.length).toBe(before); expect(sc.materials.length).toBe(mats);
    loading = false;
    sc.render();
    expect(late.late.state).toBe('running'); expect(late.late.stats.frames).toBe(1);
    late.dispose(); sc.dispose();
  });

  it('stopped half way (a track changed, the mode left): the rest is dropped and nothing is left in the scene', async () => {
    vi.spyOn(console, 'info').mockImplementation(() => {});
    for (const track of FREERUN_TRACKS) {
      const sc = scene();
      const leaked = (): string[] => sc.materials.map((m) => m.name).filter((n) => n !== 'default material');   // (the scene makes its own default on a first draw)
      const meshes = sc.meshes.length, mats = leaked().length, texs = sc.textures.length, frameObs = sc.onBeforeRenderObservable.observers.length;
      const late = mountFreeRunDressingLate(sc, track.id, trackPieces(track, tierById(1)), 'desktop', {}, { now: stepClock(), budgetMs: 3 });
      for (let i = 0; i < 4; i++) sc.render();
      expect(late.late.state).toBe('running'); expect(sc.meshes.length).toBeGreaterThan(meshes);
      late.dispose();
      expect(await late.late.done).toBe('cancelled');
      expect(sc.meshes.length).toBe(meshes); expect(leaked()).toEqual([]); expect(mats).toBe(0);
      // textures: what a one-call build leaves once disposed, and no more (headless, a sign picture that cannot be painted stays behind
      // from the engine's own constructor in both; in a browser both are empty)
      const control = scene(); control.render(); mountFreeRunDressing(control, track.id, trackPieces(track, tierById(1)), 'desktop').dispose();
      const texNames = (x: Scene): string[] => x.textures.map((t) => t.name.replace(/\d+$/, '')).sort();   // (the engine numbers its own lookup texture per scene)
      expect(texNames(sc)).toEqual(texNames(control)); expect(texs).toBe(0);
      control.dispose();
      const ran = late.late.stats.ran;
      for (let i = 0; i < 6; i++) sc.render();
      expect(late.late.stats.ran).toBe(ran); expect(sc.meshes.length).toBe(meshes);
      expect(sc.onBeforeRenderObservable.observers.filter((o) => !o._willBeUnregistered).length).toBe(frameObs);   // (the engine takes a removed observer out of its list a tick later)
      late.dispose();   // twice is safe
      expect(dressingRecords().at(-1)).toMatchObject({ modeId: 'freerun', how: 'cancelled' });
      sc.dispose();
    }
  });

  it('the scene disposed half way cancels the rest; no step runs on a dead scene', async () => {
    vi.spyOn(console, 'info').mockImplementation(() => {});
    const track = FREERUN_TRACKS[2], sc = scene();
    const late = mountFreeRunDressingLate(sc, track.id, trackPieces(track, tierById(1)), 'desktop', {}, { now: stepClock(), budgetMs: 3 });
    sc.render(); sc.render();
    const ran = late.late.stats.ran;
    sc.dispose();
    expect(await late.late.done).toBe('cancelled');
    expect(late.late.stats.ran).toBe(ran); expect(late.late.pending).toBe(0);
  });

  it('two late builds of one track are the same world (the order is fixed, whatever the frames were)', () => {
    vi.spyOn(console, 'info').mockImplementation(() => {});
    const track = FREERUN_TRACKS[3], pieces = trackPieces(track, tierById(1));
    const build = (budgetMs: number) => {
      const sc = scene();
      const late = mountFreeRunDressingLate(sc, track.id, pieces, 'desktop', {}, { now: stepClock(), budgetMs });
      while (!late.late.finished) sc.render();
      const d = describeDressing(sc); sc.dispose(); return d;
    };
    expect(build(1)).toEqual(build(50));
  });

  // THE SWITCH-OFF BUILD IS THE BUILD BEFORE THE SPLIT. The one call was cut into steps so the late build could run the same
  // lines; these sums were taken from it after it was compared, in a one-off run, with the file as it stood before the split
  // (git HEAD 7951927e: every vertex, normal, index, world matrix, material value, flag and the order meshes joined the scene,
  // 4 tracks x 2 tiers x 3 course tiers, all equal). A sum that moves means the shipped dressing moved.
  const GOLDEN: Record<string, string> = {   // spots / draws / sum
    'freight-terminal/desktop': '31/7/2f13995d', 'freight-terminal/mobile': '11/6/54871732',
    'hydro-dam/desktop': '28/6/cc221ec8', 'hydro-dam/mobile': '10/6/dffe732d',
    'neon-rooftop/desktop': '30/21/fe32b532', 'neon-rooftop/mobile': '10/9/f6b5c5ae',
    'sunken-temple/desktop': '32/4/c1b3caa4', 'sunken-temple/mobile': '11/3/291f96f8',
  };
  it('the one-call build is the build it was before the split (pinned sums, every track, both tiers)', () => {
    const got: Record<string, string> = {};
    for (const track of FREERUN_TRACKS) for (const tier of ['desktop', 'mobile']) {
      const sc = scene();
      const added = namesAtAdd(sc);
      const h = mountFreeRunDressing(sc, track.id, trackPieces(track, tierById(1)), tier);
      let hash = 2166136261;
      const eat = (str: string): void => { for (let i = 0; i < str.length; i++) hash = Math.imul(hash ^ str.charCodeAt(i), 16777619) >>> 0; };
      eat(added.join(','));
      for (const m of sc.meshes as AbstractMesh[]) {
        if (!DRESS.test(m.name)) continue;
        eat(`${m.name}|${m.getTotalVertices()}|${m.getTotalIndices()}|${m.material?.name}|${m.isPickable}|${m.receiveShadows}|${m.isWorldMatrixFrozen}|${m.isVisible}`);
        for (const kind of [VertexBuffer.PositionKind, VertexBuffer.NormalKind]) { const d = m.getVerticesData(kind) ?? []; for (let i = 0; i < d.length; i++) eat(`${Math.round(d[i] * 1e3)}`); }
        eat((m.getIndices() ?? []).join(','));
        eat(Array.from(m.getWorldMatrix().m).map((v) => Math.round(v * 1e3)).join(','));
      }
      for (const mt of sc.materials) { const p = mt as PBRMaterial; eat(`${p.name}|${p.albedoColor?.toHexString?.()}|${p.emissiveColor?.toHexString?.()}|${p.metallic}|${p.roughness}`); }
      got[`${track.id}/${tier}`] = `${h.spots}/${h.draws}/${hash.toString(16)}`;
      sc.dispose();
    }
    expect(got).toEqual(GOLDEN);
  });

  it('the one-call build keeps its record of what it made (the switch-off path)', () => {
    const track = FREERUN_TRACKS[0], sc = scene();
    const frameObs = sc.onBeforeRenderObservable.observers.length;
    const h = mountFreeRunDressing(sc, track.id, trackPieces(track, tierById(1)), 'desktop');
    // whole when the call returns, nothing queued, nothing hidden, no observer on the scene's frame
    expect(sc.onBeforeRenderObservable.observers.length).toBe(frameObs);
    const d = describeDressing(sc);
    expect(d.length).toBe(h.draws); expect(d.every((m) => m.visible && m.frozen && !m.pickable)).toBe(true);
    expect((sc.meshes as AbstractMesh[]).filter((m) => /^fr_/.test(m.name) && !/^fr_dress_/.test(m.name))).toEqual([]);   // no loose piece
    expect('late' in h).toBe(false);
    sc.dispose();
  });
});
