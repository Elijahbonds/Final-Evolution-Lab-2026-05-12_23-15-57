// lane/fight-moves (2026-12-28): THE FIGHT IS ON THE BODY. The Adventure resolved every strike, guard, parry, dodge and cast while the body
// stood or ran, because the only thing that plays a clip there (movement/view.ts) read the movement state alone. This runs the real host and
// the real view on a rig stub that records what it is told to play: take the hook out of view.ts and every case below fails.
import { afterEach, describe, expect, it } from 'vitest';
import { NullEngine, Scene, TransformNode } from '@babylonjs/core';
import { MOVES } from '@/lib/babylon/core/HordeDynamics';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import type { MoveInput } from '../contracts';
import { bindMovementView } from '../movement/view';
import { createSandbox } from '../world/sandboxSetup';
import { DODGE_FORMS, dodgeFormFor, startDodge, stepDodgeMotion } from './dash';
import { fightStateOf } from './fightState';
import { FightLook, forceLockFeet, SPELL_POSE, STRIKE_READS, strikeAt, TWIST_MAX } from './fightLook';
import { ADVENTURE_MOVES } from './strings';
import { MONSTERS } from './monsters/defs';
import { STARTER_SPELLS } from '../magic/spells';

afterEach(() => { resetFeelOverride('combat.fightBodyV1'); resetFeelOverride('combat.dodgeFormsV1'); resetFeelOverride('combat.strikeFormsV1'); setFeelUser(false); });
const knob = (id: string, v: number): void => { setFeelUser(true); setFeelSession(null); setFeelOverride(id, v); };

type Press = Partial<Pick<MoveInput, 'attackLight' | 'attackHeavy' | 'dash' | 'dashHeld' | 'guardHeld' | 'lock' | 'magic' | 'magicHeld' | 'magicSlot'>> & { x?: number; y?: number };
interface Fr { clip: string | null; over: string | null; move: string | null; moveT: number; hit: boolean; roll: number; dash: number; guard: boolean; cast: boolean; state: string }

/** The player alone in the yard, played by `press` for `frames`. */
function play(frames: number, press: (f: number) => Press | null) {
  const sb = createSandbox({ seed: 3 }), host = sb.host, p = host.player;
  for (const a of [...host.world.actors.values()]) if (a.kind === 'monster') host.despawn(a.id);
  const scene = new Scene(new NullEngine()), pose = new TransformNode('pose', scene);
  const plays: { clip: string; from01: number; rate: number }[] = [], names = new Set(['bball_idle_stand']);
  const animator = {
    clipNames: names, register: () => {}, groupFor: () => null, setSpeed: () => {},
    play: (clip: string, o: { from01?: number; speedRatio?: number } = {}) => { plays.push({ clip, from01: o.from01 ?? 0, rate: o.speedRatio ?? 1 }); return null; },
  };
  const view = bindMovementView({ animator: animator as never, poseNode: pose, actor: () => p, telemetry: () => host.movement.inspect(p.id), clock: () => host.tSec });
  const rows: Fr[] = [], casts: string[] = [];
  host.bus.on('spell:cast', (e) => { casts.push(e.spellId); });
  let now: Press | null = null;
  host.setInputSource(p.id, (o) => {
    o.move.x = now?.x ?? 0; o.move.y = now?.y ?? 0; o.camYaw = 0;
    o.attackLight = !!now?.attackLight; o.attackHeavy = !!now?.attackHeavy; o.dash = !!now?.dash; o.dashHeld = !!now?.dashHeld; o.guardHeld = !!now?.guardHeld;
    o.lock = !!now?.lock; o.magic = !!now?.magic; o.magicHeld = !!now?.magicHeld; o.magicSlot = now?.magicSlot ?? null;
  });
  for (let f = 0; f < frames; f++) {
    now = press(f);
    host.tick(); view.sync(1 / 60);
    const fs = fightStateOf(p), over = (pose.metadata as { fight?: { over: { clip: string | null; weight: number } } } | null)?.fight?.over;
    rows.push({ clip: view.clip, over: over && over.weight > 0 ? over.clip : null, move: fs.move?.id ?? null, moveT: fs.moveT, hit: fs.moveHitDone, roll: fs.rollSec, dash: fs.dashSec, guard: fs.guardWasHeld, cast: !!host.magic.castingOf(p.id), state: p.state });
  }
  view.dispose(); scene.dispose();
  return { rows, plays, casts, pose };
}
const at = (f: number, p: Press) => (n: number): Press | null => (n === f ? p : null);

describe('the fight is on the body', () => {
  it('a string: each link plays its own strike clip while it swings, and the clip is at its contact when the hit is resolved', () => {
    const { rows, plays } = play(110, (f) => (f === 20 || f === 34 || f === 48 ? { attackLight: true } : null));
    const swung = [...new Set(rows.filter((r) => r.move).map((r) => r.move!))];
    expect(swung).toEqual(['jab', 'cross', 'uppercut']);
    for (const r of rows) if (r.move) expect(r.clip, r.move).toBe(MOVES[r.move as keyof typeof MOVES].clip);
    for (const id of swung as (keyof typeof MOVES)[]) {
      const m = ADVENTURE_MOVES[id], read = STRIKE_READS[MOVES[id].clip];
      expect(strikeAt(MOVES[id], m.startupSec, m.startupSec).atSec, id).toBeCloseTo(read.contactSec, 6);
      const p = plays.find((x) => x.clip === MOVES[id].clip)!;   // it starts far enough in to be at the contact on time
      expect(p.from01 * read.clipSec + p.rate * (m.startupSec - 1 / 60), id).toBeCloseTo(read.contactSec, 1);
    }
    expect(rows[rows.length - 1].clip).toBe('bball_idle_stand');
  });
  it('the same strike twice is thrown twice', () => {
    const { plays } = play(140, (f) => (f === 20 || f === 90 ? { attackLight: true } : null));
    expect(plays.filter((p) => p.clip === 'jab')).toHaveLength(2);
  });
  it('the guard is up for as long as it is held, and down after', () => {
    const { rows } = play(80, (f) => (f >= 20 && f < 50 ? { guardHeld: true } : null));
    for (let f = 21; f < 50; f++) expect(rows[f].clip).toBe('karate_block');
    expect(rows[70].clip).toBe('bball_idle_stand');
  });
  it('a dash lunges', () => {
    const { rows } = play(60, (f) => (f === 20 ? { dash: true, dashHeld: true, y: 1 } : f === 21 ? { y: 1 } : null));
    const dashing = rows.filter((r) => r.dash > 0);
    expect(dashing.length).toBeGreaterThan(8);
    for (const r of dashing) expect(r.clip).toBe('karate_dash');
  });
  it('on the run a strike is thrown by the top half: the legs keep running', () => {
    knob('combat.strikeFormsV1', 0);   // at 1 a press at a full run is the front kick, which needs the legs
    const { rows } = play(120, (f) => (f === 80 ? { y: 1, attackLight: true } : { y: 1 }));
    const sw = rows.filter((r) => r.move);
    expect(sw.length).toBeGreaterThan(8);
    for (const r of sw) expect(r.clip).toMatch(/run|sprint|jog/);
  });
  it('a cast has a body: the throw is on while the spell is wound up', () => {
    const { rows, casts } = play(80, at(20, { magic: true }));
    const casting = rows.filter((r) => r.cast);
    expect(casts.length).toBeGreaterThan(0);
    for (const r of casting) expect(r.clip).toBe('karate_cast_throw');
  });
  it('with no lock a standing fighter turns to the foe it swings at (combat.faceFoeV1), and 0 leaves it as it stood', () => {
    const turned = (): number => {
      const { host } = createSandbox({ seed: 3 }), p = host.player;
      for (const a of [...host.world.actors.values()]) if (a.kind === 'monster') host.despawn(a.id);
      for (let i = 0; i < 20; i++) host.tick();
      const was = p.facingYaw; host.spawnMonster(MONSTERS.brute, 'side', { x: p.pos.x + 1.4, y: p.pos.y, z: p.pos.z });
      let n = 0; host.setInputSource(p.id, (o) => { o.attackLight = n++ === 1; });
      for (let i = 0; i < 12; i++) host.tick();
      return Math.abs(p.facingYaw - was);
    };
    expect(turned()).toBeGreaterThan(1.2);
    knob('combat.faceFoeV1', 0); expect(turned()).toBeLessThan(0.05); resetFeelOverride('combat.faceFoeV1');
  });
  it('knob 0 is the open world as it was: only movement clips', () => {
    knob('combat.fightBodyV1', 0);
    const { plays } = play(90, (f) => (f === 20 ? { attackLight: true } : f > 40 && f < 60 ? { guardHeld: true } : null));
    expect(plays.map((p) => p.clip).filter((c) => /karate|jab|cross/.test(c))).toEqual([]);
  });
  it('every move the book can throw has a measured contact, and every spell a pose with its release inside the clip', () => {
    for (const m of Object.values(MOVES)) { const r = STRIKE_READS[m.clip]; expect(r, m.clip).toBeTruthy(); expect(r.contactSec).toBeLessThan(r.clipSec); }
    for (const s of STARTER_SPELLS) { const p = SPELL_POSE[s.shape]; expect(p, s.id).toBeTruthy(); expect(p.releaseSec).toBeLessThan(p.clipSec); }
  });
});

describe('the dodge takes the shape of its way (combat.dodgeFormsV1)', () => {
  /** A dodge from standing still, facing +z: how far it goes, how long it protects, the speed it ends at. */
  const dodge = (x: number, z: number, grounded = true) => {
    const { host } = createSandbox({ seed: 3 }), a = host.player, fs = fightStateOf(a);
    a.facingYaw = 0; a.grounded = grounded;
    expect(startDodge(a, fs, 'roll', x, z, host.bus).ok).toBe(true);
    const iframe = a.iframeSec, sec = fs.rollSec, imp = a as unknown as { impulse?: { x: number; z: number } | null };
    let way = 0, last = 0, n = 0;
    while (fs.rollSec > 0 && n++ < 60) {
      const before = { x: a.vel.x, z: a.vel.z };
      stepDodgeMotion(a, fs, host.world, 1 / 60);
      const v = { x: before.x + (imp.impulse?.x ?? 0), z: before.z + (imp.impulse?.z ?? 0) };
      if (imp.impulse) { imp.impulse.x = 0; imp.impulse.z = 0; }
      last = Math.hypot(v.x, v.z); way += last / 60;
    }
    return { iframe, sec, way, last };
  };
  it('eight ways and no way: ahead, behind and the corners roll, the sides step, no stick backs off, off the ground tucks', () => {
    const at8 = [0, 45, 90, 135, 180, -135, -90, -45].map((d) => dodgeFormFor((d * Math.PI) / 180, true, true));
    expect(at8).toEqual(['roll', 'roll', 'stepRight', 'roll', 'roll', 'roll', 'stepLeft', 'roll']);
    expect(dodgeFormFor(0, false, true)).toBe('backstep'); expect(dodgeFormFor(0, true, false)).toBe('airTuck');
  });
  it('the roll of the forms goes as far and protects as long as the shipped one, and both hand their speed on', () => {
    knob('combat.dodgeFormsV1', 0);
    const now = dodge(0, 1);
    knob('combat.dodgeFormsV1', 1);
    const next = dodge(0, 1), side = dodge(1, 0);
    expect(now.last).toBeGreaterThan(3); expect(next.last).toBeGreaterThan(5);
    expect(Math.abs(next.way - 3.1)).toBeLessThan(0.2); expect(next.iframe).toBe(now.iframe); expect(next.sec).toBe(now.sec);
    expect(side.way).toBeLessThan(next.way); expect(side.iframe).toBeLessThan(next.iframe);
  });
  it('protection always ends before the dodge does, and the clip outlasts the push', () => {
    for (const [k, f] of Object.entries(DODGE_FORMS)) { expect(f.iframeSec, k).toBeLessThan(f.sec); expect(f.clipSec, k).toBeGreaterThanOrEqual(f.sec); expect(f.cooldownSec, k).toBeGreaterThan(f.sec); }
  });
});

describe('one roll, one clip', () => {
  it('a roll keeps the clip it started with while the locked facing turns under it', () => {
    knob('combat.dodgeFormsV1', 0);
    const { host } = createSandbox({ seed: 3 }), a = host.player, fs = fightStateOf(a), look = new FightLook();
    a.facingYaw = 0; expect(startDodge(a, fs, 'roll', 1, -0.6, host.bus).ok).toBe(true);
    const clips = new Set<string>();
    for (let i = 0; i < 20; i++) { clips.add(look.step(a, fs, null, null, 6, 1 / 60)!.clip); a.facingYaw -= 0.05; fs.rollSec -= 1 / 60; }
    expect([...clips]).toEqual(['karate_ground_roll']);
  });
});

describe('locked footwork (combat.lockFeet)', () => {
  afterEach(() => forceLockFeet(null));
  /** A locked body facing +z that moves at `deg` to its front for a second: the legs' turn, the trunk's, and which way they run. */
  const circle = (deg: number) => {
    const { host } = createSandbox({ seed: 3 }), a = host.player, fs = fightStateOf(a), look = new FightLook(), r = (deg * Math.PI) / 180;
    a.facingYaw = 0; a.vel.x = Math.sin(r) * 6; a.vel.z = Math.cos(r) * 6; a.lock = { actorId: 'brute.1', sinceSec: 0, hard: true };
    let p = null as ReturnType<FightLook['step']>;
    for (let i = 0; i < 60; i++) p = look.step(a, fs, null, null, 6, 1 / 60);
    return p;
  };
  it('at 0 a circling body has no fight pose: the run as it was', () => { expect(circle(90)).toBeNull(); });
  it('at 1 the legs go the way of the body and the chest stays on the foe, all the way round', () => {
    forceLockFeet(true);
    for (const deg of [0, 30, 60, 90, 120, 150, 180, -45, -90, -135]) {
      const p = circle(deg)!, r = (deg * Math.PI) / 180, run = p.yaw! + (p.gait < 0 ? Math.PI : 0);
      expect(p.upper).toBe(true); expect(p.gait, String(deg)).toBe(Math.abs(deg) > 111 ? -1 : 1);
      expect(Math.cos(run - r), `legs at ${deg}`).toBeGreaterThan(0.95);
      expect(Math.abs(p.yaw! + p.twist), `chest at ${deg}`).toBeLessThan(0.2); expect(Math.abs(p.twist)).toBeLessThanOrEqual(TWIST_MAX);
    }
  });
});
