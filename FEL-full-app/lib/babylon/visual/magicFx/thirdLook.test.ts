// lane/magic-fx, the third look: `fx.limbOne` (the streak on the end that lands the blow) and `fx.heatOne` (hot air over fire spells). The first ships 1 (owner, 2026-12-29), the second 0.
import { existsSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FreeCamera, NullEngine, Scene, Vector3 } from '@babylonjs/core';
import { installOffscreenShim } from '../../../../tests/helpers/canvasShim';
import { FEEL_KNOBS } from '@/lib/feel-panel/knobs';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { MOVES } from '@/lib/babylon/core/HordeDynamics';
import { heatRegistry } from '../../scene/HeatHaze';
import { bindMagicView } from '../../adventure/magic/view';
import { bindCombatView } from '../../adventure/combat/view';
import { createCombatSystem } from '../../adventure/combat/index';
import { fightStateOf } from '../../adventure/combat/fightState';
import { createArena, makeActor } from '../../adventure/combat/testArena';
import { createMagicSystem } from '../../adventure/magic/index';
import { WAVE, CONE, SPLASH } from './elements';
import { FightView } from './fightView';
import { fxKitOf } from './kit';
import { Hands, type Point } from './hands';
import { LOOK } from './palette';
import { LIMB_OF, limbOf } from './strikeLimb';
import { limbOneOn } from './switches';
import { LOCKED_MODES } from '../../scene/lookPolicy';

installOffscreenShim();
const IDS = ['fx.limbOne', 'fx.heatOne'];
const on = (id: string, v = 1): void => { setFeelUser(true); setFeelSession(null); expect(setFeelOverride(id, v), id).not.toBeNull(); };
afterEach(() => { for (const k of [...IDS, 'fx.magicOne', 'fx.hitsOne']) resetFeelOverride(k); setFeelUser(false); vi.restoreAllMocks(); });
const mk = (felTier = 'desktop'): Scene => { const s = new Scene(new NullEngine()); s.metadata = { felTier }; new FreeCamera('c', new Vector3(0, 2, -6), s); vi.spyOn(s.getEngine(), 'getDeltaTime').mockReturnValue(1000 / 60); return s; };

it('ship 1 and 0, beside their constants, in a group of their own', () => {
  const rows = FEEL_KNOBS.filter((k) => k.group === 'Magic · third look'); expect(rows.map((k) => [k.id, k.def])).toEqual([['fx.limbOne', 1], ['fx.heatOne', 0]]);
  for (const k of rows) { const [file, name] = k.source.split(' '); expect(readFileSync(file, 'utf8'), k.id).toContain(`export const ${name} = ${k.def};`); }
});

describe('the end that lands the blow', () => {
  it('every strike of the book has one: kicks a foot, the rest a hand', () => { for (const m of Object.values(MOVES)) { const l = limbOf(m.id); expect(l, m.id).not.toBeNull(); expect(/Foot/.test(l!), m.id).toBe(/kick|roundhouse|whirl|typhoon|backspin/.test(m.clip)); } expect(limbOf('no such strike')).toBeNull(); });
  it('is what lane/fight-moves measured, wherever its table is present', () => {
    const f = 'lib/babylon/combat/strikeReads.ts'; if (!existsSync(f)) return;   // (not on this branch yet: the release has it)
    const got = Object.fromEntries([...readFileSync(f, 'utf8').matchAll(/^ {2}(\w+): \{ clipSec: [^}]*?limb: '(\w+)'/gm)].map((m) => [m[1], m[2].replace('ForeArm', 'Hand')])); expect(Object.keys(got).length).toBeGreaterThan(8); for (const [clip, limb] of Object.entries(got)) if (clip in LIMB_OF) expect(LIMB_OF[clip], clip).toBe(limb);
  });
  /** A kick whose arm swings faster than its foot: which end does the streak take? `foot` = the foot's speed, m/s. */
  const kick = (foot: number): number => {
    const s = mk(), ar = createArena(), combat = createCombatSystem({ seed: 1 }), me = ar.add(makeActor('me', { x: 0, z: 0 })); let t = 0;
    vi.spyOn(Hands.prototype, 'at').mockImplementation((_id: string, name: string, out: Point) => { const v = name === 'RightHand' ? 12 : name === 'RightFoot' ? foot : 0; out.x = (name === 'RightHand' ? 0.3 : -0.3) + v * t; out.y = 1; out.z = 0; return true; });
    const view = new FightView({ scene: s, bus: ar.bus, combat, actors: ar.actors, localPlayerId: 'me' }), fs = fightStateOf(me); (fs as { move: unknown }).move = { id: 'kick', weight: 'medium', range: 1.9, arcDeg: 150, launch: false, slam: false, startupSec: 0.2, activeSec: 0.1 };
    for (let i = 0; i < 12; i++) { t += 1 / 60; fs.moveT = 0.1 + i / 60; view.kit.dt = 1 / 60; s.render(); }
    const end = (view as unknown as { swings: Map<string, { end: number }> }).swings.get('me')!.end; view.dispose(); s.dispose(); return end;
  };
  it('a kick keeps its streak on the foot though an arm swings faster; at 0 the fastest end has it, as before', () => { on('fx.hitsOne'); on('fx.limbOne', 0); expect(kick(6)).toBe(0); on('fx.limbOne'); expect(kick(6)).toBe(2); });
  it('is never on in a locked mode, whatever the switch says', () => { on('fx.limbOne'); for (const m of LOCKED_MODES) expect(limbOneOn(m), m).toBe(false); expect(limbOneOn('adventure')).toBe(true); expect(limbOneOn()).toBe(true); });
  it('a foot that is not moving does not get it: the body has no clip for that strike', () => { on('fx.hitsOne'); on('fx.limbOne'); expect(kick(0)).toBe(0); });
});

describe('hot air over fire', () => {
  const bind = (tier: string) => { const s = mk(tier), ar = createArena(), combat = createCombatSystem({ seed: 1 }), magic = createMagicSystem({ loadoutOf: () => ({ known: [], equipped: [null, null, null, null] }) }); ar.add(makeActor('me', { x: 0, z: 0 })); const cv = bindCombatView({ scene: s, bus: ar.bus, combat, actors: ar.actors, localPlayerId: 'me', burst: () => {} }), mv = bindMagicView({ scene: s, bus: ar.bus, magic, actors: ar.actors, localPlayerId: 'me', burst: () => {} }); return { s, end: () => { cv.dispose(); mv.dispose(); } }; };
  const hot = (s: Scene): number => Math.max(0, ...heatRegistry(s).sources.map((x) => x.strength));
  it('is told to the game\'s own heat pass while a fire spell burns, for fire only, and cools to nothing', () => {
    on('fx.magicOne'); on('fx.heatOne'); const { s, end } = bind('desktop'), k = fxKitOf(s)!; expect(heatRegistry(s).sources.length).toBeGreaterThan(0); s.render(); expect(hot(s)).toBe(0);
    for (const def of [WAVE.water, CONE.ice, SPLASH.shadow]) k.start(def, LOOK.water, 0, 1, 3, 0, 0, 0, 1, 3); for (let i = 0; i < 20; i++) s.render(); expect(hot(s)).toBe(0);
    for (const def of [WAVE.fire, CONE.fire, SPLASH.fire]) { k.start(def, LOOK.fire, 0, 1, 3, 0, 0, 0, 1, 3); for (let i = 0; i < 20; i++) s.render(); expect(hot(s)).toBeGreaterThan(0.5); for (let i = 0; i < 90; i++) s.render(); expect(hot(s)).toBe(0); }
    end(); expect(heatRegistry(s).sources).toHaveLength(0);
  });
  it('registers nothing at 0, nor on a phone', () => { on('fx.magicOne'); on('fx.heatOne', 0); expect(heatRegistry(bind('desktop').s).sources).toHaveLength(0); on('fx.heatOne'); expect(heatRegistry(bind('mobile').s).sources).toHaveLength(0); });
});
