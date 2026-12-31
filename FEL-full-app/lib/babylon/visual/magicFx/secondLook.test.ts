// lane/magic-fx, the second look: `fx.clearOne` (wind in flight, wind's ring, the dodge) and `fx.auraOne` (the fight modes' aura as a meter). Both ship 1 (owner, 2026-12-29, "Yes to the picks").
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FreeCamera, NullEngine, Scene, TransformNode, Vector3 } from '@babylonjs/core';
import { installOffscreenShim } from '../../../../tests/helpers/canvasShim';
import { FEEL_KNOBS, FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import * as motion from '@/lib/a11y/reducedMotion';
import { mountCombatFx } from '../../combat/combatFx';
import { drawAura } from './fightAura';
import { ART, ringOf } from './elements';
import { fxKitFor, fxKitOf, type FxKit } from './kit';
import { LOOK, SLIP } from './palette';
import { SLIPPED } from './strikes';

installOffscreenShim();
const IDS = ['fx.clearOne', 'fx.auraOne'], MODES = ['karate-vs', 'showdown', 'duel', 'mixed-combat'];
const on = (id: string, v = 1): void => { setFeelUser(true); setFeelSession(null); expect(setFeelOverride(id, v), id).not.toBeNull(); };
afterEach(() => { for (const k of [...IDS, 'fx.fightOne']) resetFeelOverride(k); setFeelUser(false); vi.restoreAllMocks(); });
const mk = (md: object = {}): Scene => { const s = new Scene(new NullEngine()); s.metadata = { felTier: 'mobile', ...md }; new FreeCamera('c', new Vector3(0, 2, -6), s); vi.spyOn(s.getEngine(), 'getDeltaTime').mockReturnValue(1000 / 60); return s; };
/** The body quads one drawing writes: how many, and how many are darker than `lum`. */
const wrote = (k: FxKit, draw: () => void, lum = 0.4): { n: number; dark: number; span: number } => {
  k.pen.begin(k.scene.activeCamera); draw(); const q = (k.pen as unknown as { q: { n: number; data: Float32Array }[] }).q[0]; let dark = 0, span = 0;
  for (let i = 0; i < q.n; i++) { const o = i * 36; if (0.21 * q.data[o + 3] + 0.72 * q.data[o + 4] + 0.07 * q.data[o + 5] < lum) dark++; for (let v = 0; v < 4; v++) span = Math.max(span, Math.hypot(q.data[o + v * 9], q.data[o + v * 9 + 2])); }
  return { n: q.n, dark, span };
};

describe('the switches', () => {
  it('ship 1, beside their constants, in a group of their own', () => {
    expect(FEEL_KNOBS.filter((k) => k.group === 'Magic · second look').map((k) => [k.id, k.def])).toEqual(IDS.map((id) => [id, 1]));
    for (const id of IDS) { const k = FEEL_KNOB_BY_ID.get(id)!, [file, name] = k.source.split(' '); expect(readFileSync(file, 'utf8'), id).toContain(`export const ${name} = 1;`); expect(k.label + k.hint).not.toMatch(/'/); }
  });
});

describe('the faint ones', () => {
  const shapes: [string, (k: FxKit) => void][] = [
    ['wind in flight', (k) => ART.wind.head(k, 0, 1, 0, 0, 0, 1, 0.66, 0.2, 1, false)],
    ['the ring of wind', (k) => ringOf(k, 'wind', 0, 0.03, 0, 0, 1, 0, 0.8, 0.9, 1)],
    ['the dodge', (k) => { const f = k.start(SLIPPED, SLIP, 0, 1, 0, 0, 1, 0, 0); f.on = false; SLIPPED.air!(k, f, 0.3); }],
  ];
  it('each has more dark behind it than before, and at 0 is drawn as it was', () => {
    for (const [name, draw] of shapes) { const k = fxKitFor(mk()); on('fx.clearOne', 0); const was = wrote(k, () => draw(k)); on('fx.clearOne'); const now = wrote(k, () => draw(k)); on('fx.clearOne', 0); expect(wrote(k, () => draw(k)), name).toEqual(was); expect(now.dark, name).toBeGreaterThan(was.dark); }
  });
  it('with reduced motion wind stands still and the dodge leaves one shape, not three', () => {
    on('fx.clearOne'); const k = fxKitFor(mk()), full = wrote(k, () => shapes[2][1](k)).n; vi.spyOn(motion, 'motionPolicy').mockReturnValue({ ...motion.motionPolicy(), reduced: true }); k.frame(); expect(k.reduced).toBe(true); expect(wrote(k, () => shapes[2][1](k)).n).toBeLessThan(full);
    const at = (t: number): string => { k.now = t; k.pen.begin(k.scene.activeCamera); shapes[1][1](k); return Array.from((k.pen as unknown as { q: { data: Float32Array }[] }).q[0].data.slice(0, 36)).join(); }; expect(at(1)).toBe(at(2));
  });
  it('no other element is touched', () => { const k = fxKitFor(mk()); for (const e of Object.keys(LOOK).filter((x) => x !== 'wind') as (keyof typeof LOOK)[]) { on('fx.clearOne', 0); const a = wrote(k, () => ringOf(k, e, 0, 0.03, 0, 0, 1, 0, 0.8, 0.9, 1)); on('fx.clearOne'); expect(wrote(k, () => ringOf(k, e, 0, 0.03, 0, 0, 1, 0, 0.8, 0.9, 1)), e).toEqual(a); } });
});

describe('the aura as a meter', () => {
  const run = (modeId: string, level: number) => { const s = mk({ felModeId: modeId }), root = new TransformNode('fighter', s); root.position.set(1, 0, 2); const fx = mountCombatFx(s); fx.aura('me', root, level, '#ffd36b'); for (let i = 0; i < 120; i++) fx.tick(1 / 60); s.render(); s.render(); return { s, fx, column: s.getMeshByName('cfx_aura_me')!.isEnabled(), body: fxKitOf(s)?.pen.counts.body ?? 0 }; };
  it('takes the column and its light away in the four modes, and gives them back at 0', () => {
    on('fx.fightOne'); for (const m of MODES) { on('fx.auraOne'); const a = run(m, 0.6); expect(a.column, m).toBe(false); expect(a.body, m).toBeGreaterThan(0); on('fx.auraOne', 0); for (let i = 0; i < 5; i++) a.fx.tick(1 / 60); a.s.render(); a.s.render(); expect(a.s.getMeshByName('cfx_aura_me')!.isEnabled(), `${m} back`).toBe(true); expect(fxKitOf(a.s)!.pen.counts.body, `${m} back`).toBe(0); a.s.dispose(); }
  });
  it('works without the other fight effects, and spends no particle', () => { on('fx.fightOne', 0); on('fx.auraOne'); const a = run('showdown', 1); expect(a.column).toBe(false); expect(a.body).toBeGreaterThan(0); expect((a.s.particleSystems.find((p) => p.name === 'cfx_aura_motes_me') as unknown as { _stopped: boolean })._stopped, 'no motes').toBe(true); a.s.dispose(); });
  it('goes when the meter is told to, and when the round clears', () => { on('fx.auraOne'); const a = run('duel', 0.8); a.fx.clearAuras(); for (let i = 0; i < 240; i++) a.fx.tick(1 / 60); a.s.render(); a.s.render(); expect(fxKitOf(a.s)!.pen.counts.body).toBe(0); a.s.dispose(); });
  it('fuller is more, full is the threads as well, an empty one draws nothing, and it stays within a step of the feet', () => {
    const k = fxKitFor(mk()), n = (level: number) => wrote(k, () => drawAura(k, { x: 0, y: 0, z: 0, level, hex: '#ffd36b' }, 3)); expect(n(0.02).n).toBe(0); expect(n(0.8).n).toBeGreaterThan(n(0.3).n); expect(n(1).n - n(0.96).n).toBeGreaterThan(15); expect(n(1).span).toBeLessThan(1.25);
  });
  it('two fighters full at once and a special fit the phone\'s room: nothing is dropped', () => { on('fx.fightOne'); on('fx.auraOne'); const s = mk({ felModeId: 'showdown' }), fx = mountCombatFx(s); for (const key of ['me', 'foe']) fx.aura(key, new TransformNode(key, s), 1, '#ffd36b'); for (let i = 0; i < 120; i++) fx.tick(1 / 60); fx.hit(new Vector3(0, 1, 0), { x: 0, z: 2 }, 'special'); fx.slam(new Vector3(0, 0, 0), 1.5); s.render(); s.render(); expect(fxKitOf(s)!.pen.counts.dropped).toBe(0); expect(fxKitOf(s)!.pen.meshes.filter((m) => m.isEnabled())).toHaveLength(1); s.dispose(); });
});
