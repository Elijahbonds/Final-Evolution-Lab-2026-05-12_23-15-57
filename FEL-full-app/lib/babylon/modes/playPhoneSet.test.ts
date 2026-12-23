import { afterEach, describe, expect, it } from 'vitest';
import { Color3, FreeCamera, HemisphericLight, MeshBuilder, NullEngine, PBRMaterial, ParticleSystem, Scene, Vector3 } from '@babylonjs/core';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import budget from '../config/mobileBudget.json';
import { movesByConstruction } from '../scene/ShadowCache';
import { phoneModeCeiling } from '../visual/ParticleBudget';
import { mountPlayPhoneSet, playSetCell, playSetPieces } from './playPhoneSet';
import { PLAY_PHONE_CEILING, mountPlayPhoneFx } from './playPhoneFx';

// play-fixes: the park, the course and the gauntlet stood over their phone rows on active meshes; the still set is a few meshes now.
let engine: NullEngine | null = null;
function world(tier: string, modeId = 'skateboard'): Scene {
  engine = new NullEngine(); const s = new Scene(engine); s.metadata = { felTier: tier, felModeId: modeId };
  new FreeCamera('c', new Vector3(0, 4, -8), s); new HemisphericLight('l', Vector3.Up(), s); return s;
}
const knob = (id: string, v: number): void => { setFeelUser(true); setFeelSession(null); setFeelOverride(id, v); };
afterEach(() => { engine?.dispose(); engine = null; setFeelUser(false); });

const STILL = ['rail_0', 'rail_1', 'bowl_0', 'ramp_0', 'plaza_bench', 'wall_fence_0', 'park_floor', 'vs_board_1'];
const LIVE = ['deck_slab', 'deck_wheel_0', 'balloon_3', 'boostTrail', 'kart_body_Mesh_0', 'reticle', 'carn_ball', 'fel_decal_scuff', 'acc_161_chain', 'Body_c', 'Mesh_0'];
function park(s: Scene): void {
  const m = new PBRMaterial('concrete', s); m.albedoColor = Color3.FromHexString('#8a8a8a'); m.metallic = 0;
  for (const n of [...STILL, ...LIVE]) { const b = MeshBuilder.CreateBox(n, {}, s); b.material = m; b.alwaysSelectAsActiveMesh = true; }
}
const shown = (s: Scene): string[] => { const a = s.getActiveMeshes(); return a.data.slice(0, a.length).map((m) => m.name); };

describe('the play modes on a phone: the still set merged (perf.playPhoneSet)', () => {
  it('takes the still pieces and nothing that moves, is worn or is painted on', () => {
    const s = world('mobile'); park(s);
    expect(playSetPieces(s, 'skateboard').map((m) => m.name).sort()).toEqual([...STILL].sort());
  });
  it('draws them as one mesh, leaves the rest, and gives every piece back on dispose', async () => {
    knob('perf.playPhoneSet', 1);
    const s = world('mobile'); park(s); s.render(); const before = shown(s).length;
    const h = mountPlayPhoneSet(s, 'skateboard', Promise.resolve())!;
    for (let i = 0; i < 200 && (!h.stats().batches || h.stats().on < h.stats().batches); i++) { s.render(); await new Promise((r) => setTimeout(r, 20)); }
    s.render();
    const st = h.stats(), after = shown(s);
    expect(st.on, st.why.join(' ; ')).toBe(st.batches); expect(st.pieces).toBe(STILL.length);
    expect(after.length).toBe(before - st.pieces + st.batches);
    for (const n of LIVE) expect(after).toContain(n);
    h.dispose(); s.render(); expect(shown(s).length).toBe(before);
  }, 30_000);
  it('what the camera can fade is merged by quarters: a rail fading puts back its own quarter and no other', async () => {
    knob('perf.playPhoneSet', 1);
    const s = world('mobile'); park(s);
    const at = (n: string, x: number, z: number): void => { const m = s.getMeshByName(n)!; m.position.set(x, 0, z); m.computeWorldMatrix(true); };
    STILL.forEach((n, i) => at(n, i % 2 ? 10 : -10, i % 4 < 2 ? 10 : -10));
    expect(new Set(STILL.map((n) => playSetCell(s.getMeshByName(n)!))).size).toBe(4);
    const h = mountPlayPhoneSet(s, 'skateboard')!;
    for (let i = 0; i < 200 && (!h.stats().batches || h.stats().on < h.stats().batches); i++) { s.render(); await new Promise((r) => setTimeout(r, 20)); }
    expect(h.stats().on, h.stats().why.join(' ; ')).toBe(4); expect(h.stats().batches).toBe(4);
    s.getMeshByName('rail_0')!.visibility = 0.5; s.render(); expect(h.stats().on).toBe(3);
    s.getMeshByName('rail_0')!.visibility = 1; s.render(); expect(h.stats().on).toBe(4);
  }, 30_000);
  it("the board and the events' balls are shadow movers from the start, later ones too (baked as scenery, the first move re-drew the stage's shadows)", async () => {
    knob('perf.playPhoneSet', 1);
    const s = world('mobile'); park(s); mountPlayPhoneSet(s, 'gauntlet');
    for (const n of ['deck_slab', 'boostTrail', 'carn_ball']) expect(movesByConstruction(s.getMeshByName(n) as never), n).toBe(true);
    expect(movesByConstruction(s.getMeshByName('rail_0') as never)).toBe(false);
    const late = MeshBuilder.CreateBox('deck_grip', {}, s); await new Promise((r) => setTimeout(r, 20));
    expect(movesByConstruction(late as never)).toBe(true);
  });
  it('nothing on desktop, nor on a phone at 0', () => {
    knob('perf.playPhoneSet', 1); expect(mountPlayPhoneSet(world('desktop'), 'skateboard')).toBeNull(); engine?.dispose();
    knob('perf.playPhoneSet', 0); expect(mountPlayPhoneSet(world('mobile'), 'skateboard')).toBeNull();
  });
});

describe('the play modes on a phone: the particle cut (perf.playPhoneFx)', () => {
  it('at 1 each mode has its row as the ceiling and its steady streams stop; at 0 nothing changes', () => {
    const rows = (budget as { modes: Record<string, { budget: { particles: number } }> }).modes;
    for (const [id, c] of Object.entries(PLAY_PHONE_CEILING)) expect(c, id).toBeLessThanOrEqual(rows[id].budget.particles);
    const s = world('mobile'); const ps = new ParticleSystem('speedLines', 10, s); ps.emitRate = 40;
    knob('perf.playPhoneFx', 0); expect(phoneModeCeiling(s)).toBeNull(); expect(mountPlayPhoneFx(s, 'skateboard')).toBeNull();
    knob('perf.playPhoneFx', 1); expect(phoneModeCeiling(s)).toBe(0);
    mountPlayPhoneFx(s, 'skateboard'); s.onBeforeRenderObservable.notifyObservers(s); expect(ps.emitRate).toBe(0);
    s.metadata.felTier = 'desktop'; expect(phoneModeCeiling(s)).toBeNull();
  });
});
