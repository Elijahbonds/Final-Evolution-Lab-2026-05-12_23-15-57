// lane/lock-swarm: The Hundred's crowd taking turns (combat.hordeTurns, 0) beside the crowd as it was, on the mode's own brain, caps and spacing.
import { describe, expect, it } from 'vitest';
import { HORDE_TURNS, HORDE_TURNS_ON, SPAWN_CLEAR_M, clearOfHero, mayGoIn, mayPress, mayStart, ringOf, ringStep } from './HordeTurns';
import { ENEMY_ATTACK, EnemyBrain, VITALS, maxAttackers } from './NeoCombatCore';
import { BODY_SPACING, STEERING_PRESETS } from './MobSteering';

/** The mode's cycle with plain numbers: n bodies, a hero standing at the middle, looking up +z, a camera behind that sees a 100 degree cone. */
export function hordeSim(n: number, wave: number, turns: boolean, sec = 40) {
  const dt = 1 / 60, kinds = ['striker', 'rusher', 'flanker'] as const;
  const E = Array.from({ length: n }, (_, i) => ({ x: Math.sin((i / n) * 6.283) * 9, z: Math.cos((i / n) * 6.283) * 9, b: new EnemyBrain(wave), orbit: 0, at: 0, ring: 0, dir: i % 2 ? 1 : -1, off: 0, go: false, v: STEERING_PRESETS[kinds[i % 3]].maxSpeed }));
  const o = { strikes: 0, hits: 0, sameBeat: 0, unwarned: 0, near: 0, most: 0, frames: 0 }; let last = -9, safe = -9;
  for (let f = 0; f < sec * 60; f++) {
    const t = f * dt; let att = 0, inn = 0; for (const e of E) { if (e.b.attacking) att++; if (e.go) inn++; } const cap = maxAttackers(wave);
    const wait = (e: (typeof E)[number], i: number) => { e.orbit = t + (turns ? HORDE_TURNS.holdMaxSec : 0.34); e.at = t; e.ring = turns ? ringOf(i) : 0; if (e.go) { e.go = false; inn--; } };
    E.forEach((e, i) => {
      const d = Math.hypot(e.x, e.z) || 1e-3, seen = e.z > -4.5 && Math.abs(Math.atan2(e.x, e.z + 6)) < 0.87; e.off = seen ? 0 : e.off || t;
      if (e.b.phase !== 'pursue') { const ev = e.b.step(dt); if (ev === 'land' && d < ENEMY_ATTACK.hitRange && t >= safe) { o.hits++; safe = t + VITALS.hurtIframeSec; } if (ev === 'resume' && e.go) { e.go = false; inn--; } return; }
      if (e.orbit) {
        const k = (e.dir / d) * ENEMY_ATTACK.orbitSpeed * dt, r = e.ring ? ringStep(d, e.ring, dt) / d : 0, x = e.x, z = e.z; e.x += z * k + x * r; e.z += -x * k + z * r;
        if (t >= e.orbit || (e.ring && mayPress(t - e.at, mayGoIn(inn, cap), e.ring))) { e.orbit = 0; if (e.ring && !e.go) { e.go = true; inn++; } } return;
      }
      if (turns && !e.go && d < ringOf(i) + 0.2) { if (mayGoIn(inn, cap)) { e.go = true; inn++; } else { wait(e, i); return; } }
      if (d > 0.9) { e.x -= (e.x / d) * e.v * dt; e.z -= (e.z / d) * e.v * dt; return; }
      const free = att < cap;
      if (turns ? mayStart(free, t - last, !e.off, e.off ? t - e.off : 0) : free) { e.b.engage(); att++; o.strikes++; if (t - last < 0.1) o.sameBeat++; if (e.off && t - e.off < 0.4) o.unwarned++; last = t; }
      else wait(e, i);
    });
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) { const p = E[a], q = E[b], x = q.x - p.x, z = q.z - p.z, d = Math.hypot(x, z) || 1e-3; if (d < BODY_SPACING) { const s = (BODY_SPACING - d) / 2 / d; p.x -= x * s; p.z -= z * s; q.x += x * s; q.z += z * s; } }
    if (t > 5) { let c = 0; for (const e of E) if (Math.hypot(e.x, e.z) < 1.8) c++; o.near += c; o.most = Math.max(o.most, c); o.frames++; }
  }
  return { ...o, perMin: Math.round(o.strikes * 60 / sec), nearAvg: +(o.near / o.frames).toFixed(1) };
}

describe('the crowd takes turns', () => {
  it('ships off: it only reaches Karate Endless, which is locked (owner, 2026-12-29)', () => expect(HORDE_TURNS_ON).toBe(0));
  it('a start needs a slot, a beat since the last one, and an arrow that has burnt when it cannot be seen', () => {
    expect(mayStart(true, 1, true, 0)).toBe(true); expect(mayStart(false, 1, true, 0)).toBe(false); expect(mayStart(true, 0.05, true, 0)).toBe(false);
    expect(mayStart(true, 1, false, 0.1)).toBe(false); expect(mayStart(true, 1, false, 0.5)).toBe(true);
  });
  it('a waiting one goes in when there is a slot, the near ring first, and is never left out for good', () => {
    expect(mayPress(0.35, true, 2.1)).toBe(true); expect(mayPress(0.35, true, 3.7)).toBe(false); expect(mayPress(1, false, 2.1)).toBe(false); expect(mayPress(HORDE_TURNS.holdMaxSec, false, 3.7)).toBe(true);
    expect(ringStep(1, 3, 0.1)).toBeCloseTo(0.22, 5); expect(ringStep(5, 3, 0.1)).toBeCloseTo(-0.22, 5); expect(ringStep(3.01, 3, 0.1)).toBeCloseTo(-0.01, 5);
  });
  it.each([[1, 8], [5, 12], [9, 12]])('wave %i, %i bodies: fewer on top of the hero, none starting on the same beat, the pressure kept', (wave, n) => {
    const was = hordeSim(n, wave, false), now = hordeSim(n, wave, true); console.info('[horde]', wave, n, JSON.stringify(was), JSON.stringify(now));
    expect(now.sameBeat).toBe(0); expect(now.unwarned).toBe(0); expect(now.nearAvg).toBeLessThan(was.nearAvg * 0.85);
    // pressure = clean hits on a hero who only stands there: today most of a pack strikes in step, and all but the first land in the hurt window
    expect(now.hits).toBeGreaterThan(was.hits * 0.9);
  });
  it('nobody arrives on top of the hero: a spot too close is swapped for the far side, which is clear', () => {
    for (let k = 0; k < 40; k++) for (const h of [0, 3, 6, 9]) { const a = k * 0.157, x = Math.sin(a) * 9, z = Math.cos(a) * 9, ok = clearOfHero(x, z, 0, h); if (!ok) expect(clearOfHero(-x, -z, 0, h)).toBe(true); }
    expect(SPAWN_CLEAR_M).toBeGreaterThan(3);
  });
});
