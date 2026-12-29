// lane/fight-moves (2026-12-28): the shipped roll's three faults, in the real host. It stopped dead, dropped every press, and its body went 14 cm
// through the floor (the last is in body/fightBody.test.ts).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { createSandbox } from '../world/sandboxSetup';
import { fightStateOf } from './fightState';
import { ADVENTURE_MOVES, STICK_STRIKES, stickStrike, stickWay } from './strings';
import { DODGE } from './tuning';

/** What the roll was before: 7.4 m/s on every step but the last, which stopped it. */
const BEFORE_M = DODGE.rollSpeed * (Math.ceil(DODGE.rollSec * 60) - 1) / 60;
/** A locked roll sideways from standing; `hold` keeps the stick over afterwards. */
function roll(hold: boolean) {
  const { host } = createSandbox({ seed: 3 }), p = host.player, all = [...host.world.actors.values()].filter((a) => a.kind === 'monster'), foe = all[0];
  for (const a of all.slice(1)) host.despawn(a.id);
  p.pos.x = 0; p.pos.z = 60; p.facingYaw = 0;
  let f = 0, from: { x: number; z: number } | null = null, sec = 0, iframe = 0, slowest = Infinity, after = 0; const speeds: number[] = [];
  host.setInputSource(p.id, (o) => { o.camYaw = 0; o.lock = f === 15; o.dash = f === 25; o.move.x = f === 25 || (hold && f > 25) ? 1 : 0; o.move.y = 0; });
  for (; f < 110; f++) {
    foe.pos.x = 0; foe.pos.z = 72; foe.vel.x = foe.vel.z = 0; foe.stunSec = Math.max(foe.stunSec, 0.3);
    const was = fightStateOf(p).rollSec, at = { x: p.pos.x, z: p.pos.z };
    host.tick();
    const now = fightStateOf(p).rollSec;
    if (!was && now) { from = at; iframe = p.iframeSec; }
    if (from) { speeds.push(Math.hypot(p.vel.x, p.vel.z)); if (now) sec += 1 / 60; else if (after++ < 20) slowest = Math.min(slowest, Math.hypot(p.vel.x, p.vel.z)); }
  }
  const steps = speeds.slice(1).map((v, i) => Math.abs(v - speeds[i]));
  return { m: Math.hypot(p.pos.x - from!.x, p.pos.z - from!.z), sec, iframe, slowest, brake: Math.max(...steps.slice(2)) };
}
/** The fight as it was before the new strikes and dodges went on (owner, 2026-12-28): the three switches at 0. */
const formsOff = (): void => { setFeelUser(true); setFeelSession(null); for (const id of ['combat.strikeFormsV1', 'combat.dodgeFormsV1', 'combat.stickStrikesV1']) setFeelOverride(id, 0); };
afterEach(() => { for (const id of ['combat.strikeFormsV1', 'combat.dodgeFormsV1', 'combat.stickStrikesV1']) resetFeelOverride(id); setFeelUser(false); });
describe('the roll with the forms at 0', () => {
  beforeEach(formsOff);
  it('goes as far, lasts as long and protects as long as it did, and no longer stops in one frame', () => {
    const r = roll(false);
    expect(Math.abs(r.m - BEFORE_M), `${r.m} m, before ${BEFORE_M}`).toBeLessThan(0.15);
    expect(Math.abs(r.sec - DODGE.rollSec)).toBeLessThan(0.035); expect(r.iframe).toBeCloseTo(DODGE.rollIframeSec, 1);
    expect(r.brake).toBeLessThan(0.6);   // m/s in one frame; it was 7.4
  });
  it('with the stick held the run takes over from it without a halt', () => { expect(roll(true).slowest).toBeGreaterThan(3); });
});

describe('the eight stick strikes (combat.stickStrikesV1)', () => {
  afterEach(() => { resetFeelOverride('combat.stickStrikesV1'); setFeelUser(false); });
  const EIGHT = ['airHook', 'backSpin', 'kick', 'roundhouse', 'spinElbow', 'typhoon', 'uppercutLink', 'whirl'];
  it('the table reaches exactly the eight that nothing reached, once each', () => { expect(STICK_STRIKES.map((s) => s.move).sort()).toEqual(EIGHT); });
  it('it leaves every direction that already meant something alone', () => {
    const o = { link: 1, air: false, airborne: false, afterDash: false };
    expect(stickStrike('light', 'f', o)).toBeNull(); expect(stickStrike('heavy', 'f', o)).toBeNull(); expect(stickStrike('heavy', 'b', o)).toBeNull();
    for (const b of ['light', 'heavy'] as const) for (const w of ['f', 'b'] as const) expect(stickStrike(b, w, { ...o, link: 3 })).toBeNull();
    for (const b of ['light', 'heavy'] as const) for (const link of [1, 2, 3]) { expect(stickStrike(b, 'n', { ...o, link })).toBeNull(); expect(stickStrike(b, 's', { ...o, link, airborne: true })).toBeNull(); }
    expect(stickStrike('light', 's', { ...o, afterDash: true })).toBeNull();
    expect([0, 60, 120, 180].map((d) => stickWay({ x: Math.sin(d * Math.PI / 180), z: Math.cos(d * Math.PI / 180) }, 0))).toEqual(['f', 's', 's', 'b']);
  });
  /** Real presses at a foe held still in front; the stick (from the camera, facing the foe) is on the press's own frames. */
  const thrown = (keys: [number, 'L' | 'H', number, number][], air = false, lock = true): string[] => {
    const { host } = createSandbox({ seed: 3 }), p = host.player, all = [...host.world.actors.values()].filter((a) => a.kind === 'monster'), foe = all[0];
    for (const a of all.slice(1)) host.despawn(a.id);
    p.pos.x = 0; p.pos.z = 60; p.facingYaw = 0;
    let f = 0; const out: string[] = []; let was: unknown = null;
    host.setInputSource(p.id, (o) => { const k = keys.find((x) => x[0] === f); o.camYaw = 0; o.lock = lock && f === 12; o.attackLight = k?.[1] === 'L'; o.attackHeavy = k?.[1] === 'H'; o.move.x = k?.[2] ?? 0; o.move.y = k?.[3] ?? 0; });
    for (; f < 120; f++) {
      foe.pos.x = p.pos.x; foe.pos.z = p.pos.z + 1.5; foe.stats.hp.cur = foe.stats.hp.max; foe.stunSec = Math.max(foe.stunSec, 0.3); fightStateOf(foe).airSec = air ? 0.5 : 0;
      host.tick(); const m = fightStateOf(p).move; if (m && m !== was) out.push(m.id); was = m;
    }
    return out;
  };
  const WAY = { f: [0, 1], b: [0, -1], s: [1, 0], n: [0, 0] } as const;
  const LEAD = { open: 0, link: 1, end: 2, air: 0 } as const;
  const press = (s: (typeof STICK_STRIKES)[number], lock = true): string => {
    const keys: [number, 'L' | 'H', number, number][] = Array.from({ length: LEAD[s.place] }, (_, k) => [30 + k * 14, 'L', 0, 0]);
    const w = WAY[s.ways[0]]; keys.push([30 + keys.length * 14, s.button === 'light' ? 'L' : 'H', w[0], w[1]]);
    return thrown(keys, s.place === 'air', lock).pop()!;
  };
  it('at 1 real presses throw each of the eight; at 0 none of them', () => {
    formsOff();
    expect(STICK_STRIKES.map((s) => press(s)).filter((m) => EIGHT.includes(m))).toEqual([]);
    setFeelUser(true); setFeelSession(null); setFeelOverride('combat.stickStrikesV1', 1);
    expect(STICK_STRIKES.map((s) => press(s))).toEqual(STICK_STRIKES.map((s) => s.move));
    expect(STICK_STRIKES.map((s) => press(s, false)), 'with no lock').toEqual(STICK_STRIKES.map((s) => s.move));
    expect(ADVENTURE_MOVES.kick.dmg).toBe(13);
  });
});

describe('a blow moves the foe that takes it (lane/fight-moves)', () => {
  /** The highest and furthest the foe goes; `keys` are frames of light presses, the last one the string's launcher. */
  const hit = (id: string, heavyAt: number | null, lights: number[]) => {
    const { host } = createSandbox({ seed: 3 }), p = host.player, foe = host.world.actors.get(id)!;
    for (const a of [...host.world.actors.values()]) if (a.kind === 'monster' && a !== foe) host.despawn(a.id);
    p.pos.x = 0; p.pos.z = 60; foe.stats.hp.max = foe.stats.hp.cur = 900; let f = 0, up = 0, back = 0;
    host.setInputSource(p.id, (o) => { o.attackLight = lights.includes(f); o.attackHeavy = f === heavyAt; });
    for (; f < 150; f++) { if (f < 18) { foe.pos.x = 0; foe.pos.y = 0; foe.pos.z = 61.5; } if (f < 20) foe.stunSec = 0.3; host.tick(); if (f > 20) { up = Math.max(up, foe.pos.y); back = Math.max(back, foe.pos.z - 61.5); } }
    return { up, back, landed: foe.pos.y };
  };
  it('the launcher at the end of a string throws a reeling foe up and back, and it comes down again (it never left the ground)', () => {
    for (const id of ['swarm.1', 'skitter.1', 'caster.1']) { const r = hit(id, null, [20, 34, 48]); expect(r.up, id).toBeGreaterThan(1.5); expect(r.back, id).toBeGreaterThan(1); expect(r.landed, id).toBeLessThan(0.05); }
    expect(hit('skitter.1', 20, []).up).toBeGreaterThan(1.5);
  });
  it('a brute still stands its ground', () => { expect(hit('brute.1', null, [20, 34, 48]).up).toBe(0); });
});
