// hoops-calls (owner 2026-12-01, `pass-controls`): hold = lob, double tap = bounce, a plain tap = today's pass (hoops/passVariants).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { Vector3 } from '@babylonjs/core';
import {
  PassGesture, variantPicker, passVariantsOn, PASS_VARIANTS_ON, PASS_LOB_HOLD_MS, PASS_DOUBLE_TAP_MS, LOB_PASS_APEX_M, LOB_PASS_SPEED_MPS,
  BOUNCE_PICK_M, LOB_CATCH_PICK_M, CHEST_PICK_M,
} from './passVariants';
import { PassFlight, PASS_SPEED } from '../core/BallHandling';
import { LocalInputSource } from '../core/PlayerSlot';
import { reachTop } from './blocks';
import * as PV from './passVariants';
import { FEEL_KNOB_BY_ID } from '../../feel-panel/knobs';

const F = 1000 / 60;   // one 60 Hz frame: a press is seen on the next frame, so a read lands up to two frames after the event
/** Run a press timeline (ms of each A press / release) through the reader at 60 Hz: what it throws and when. */
function read(evs: { at: number; down: boolean }[]): { p: string | null; at: number } {
  const g = new PassGesture(); const src = new LocalInputSource(); const q = [...evs];
  for (let f = 0; f < 90; f++) {
    const now = f * F;
    while (q.length && q[0].at <= now) { const e = q.shift()!; src.feed({ t: 'button', btn: 'A', pressed: e.down }); }
    const it = src.poll();
    const p = g.step(!!it.pass, !!it.passHeld, now, PASS_LOB_HOLD_MS, PASS_DOUBLE_TAP_MS);
    if (p) return { p, at: now - evs[0].at };
  }
  return { p: null, at: -1 };
}

describe('the PASS button reads tap / hold / double tap', () => {
  it('ships ON with a 120 ms double tap (owner 2026-12-01, round 2: "Try it, shorter double-tap (120 ms)"; the owner accepts that the hold is the lob, not the pass fake; was OFF and 170)', () => {
    expect(PASS_VARIANTS_ON).toBe(1);
    expect(passVariantsOn()).toBe(true);
    expect(PASS_DOUBLE_TAP_MS).toBe(120);
  });
  it('the 120 ms window still tells a tap from a double tap at 60 Hz: a second press inside it is a bounce, one past it is a second pass', () => {
    // presses this far apart (ms): inside the window -> a bounce; past it by more than a frame -> two taps. The edge itself sits
    // between 120 and ~137 ms: a second press seen on the frame the window closes is still read first (a bounce).
    for (const gap of [60, 80, 100]) {
      const r = read([{ at: 1, down: true }, { at: 1 + gap / 2, down: false }, { at: 1 + gap, down: true }, { at: 1 + gap + 50, down: false }]);
      expect(r.p, `${gap} ms apart`).toBe('bounce');
    }
    for (const gap of [160, 170, 220]) {
      const r = read([{ at: 1, down: true }, { at: 1 + 50, down: false }, { at: 1 + gap, down: true }, { at: 1 + gap + 50, down: false }]);
      expect(r.p, `${gap} ms apart`).toBe('tap');
      expect(r.at, `${gap} ms apart: the first tap is thrown before the second press`).toBeLessThanOrEqual(gap + 2 * F);
    }
    // and the wait a plain tap pays is the window and a frame or two, never the old 170
    const t = read([{ at: 1, down: true }, { at: 61, down: false }]);
    expect(t.p).toBe('tap'); expect(t.at).toBeLessThan(170);
  });
  it('a plain tap is today\'s pass, thrown when the double-tap window closes — never later', () => {
    for (const len of [40, 80, 120]) {
      const r = read([{ at: 1, down: true }, { at: 1 + len, down: false }]);
      expect(r.p).toBe('tap');
      expect(r.at).toBeLessThanOrEqual(PASS_DOUBLE_TAP_MS + 2 * F);
    }
  });
  it('a tap held past the window but let go before the hold is still a tap, thrown on the release', () => {
    const r = read([{ at: 1, down: true }, { at: 185, down: false }]);
    expect(r.p).toBe('tap'); expect(r.at).toBeLessThanOrEqual(185 + 2 * F);
  });
  it('a hold is a lob, thrown at the hold (not on the release)', () => {
    const r = read([{ at: 1, down: true }, { at: 900, down: false }]);
    expect(r.p).toBe('lob'); expect(r.at).toBeGreaterThanOrEqual(PASS_LOB_HOLD_MS - F); expect(r.at).toBeLessThanOrEqual(PASS_LOB_HOLD_MS + 2 * F);
  });
  it('a second press inside the window is a bounce, thrown on that press', () => {
    const r = read([{ at: 1, down: true }, { at: 50, down: false }, { at: 110, down: true }, { at: 170, down: false }]);
    expect(r.p).toBe('bounce'); expect(r.at).toBeLessThanOrEqual(110 + 2 * F);
  });
  it('two taps further apart are two plain passes, and a held second press of a double tap is not also a lob', () => {
    const g = new PassGesture(); const out: string[] = [];
    const pressAt = [0, 300], upAt = [60, 360];
    for (let f = 0; f < 45; f++) {
      const now = f * F, prev = now - F;
      const edge = pressAt.some((t) => t > prev && t <= now);
      const held = pressAt.some((t, i) => now >= t && now < upAt[i]);
      const p = g.step(edge, held, now, PASS_LOB_HOLD_MS, PASS_DOUBLE_TAP_MS);
      if (p) out.push(p);
    }
    expect(out).toEqual(['tap', 'tap']);
    const h = new PassGesture(); const got: string[] = [];
    for (const [now, edge, held] of [[0, true, true], [40, false, false], [100, true, true], [400, false, true], [800, false, true]] as [number, boolean, boolean][]) { const p = h.step(edge, held, now, 200, 170); if (p) got.push(p); }
    expect(got).toEqual(['bounce']);
  });
  it('a reset drops a press being read', () => {
    const g = new PassGesture(); g.step(true, true, 0); expect(g.pending).toBe(true); g.reset(); expect(g.pending).toBe(false);
    expect(g.step(false, false, 500)).toBeNull();
  });
  it('the slot reports the PASS button held (passHeld) as a level, and Space\'s made-up A never holds it', () => {
    const s = new LocalInputSource();
    s.feed({ t: 'button', btn: 'A', pressed: true }); expect(s.poll().passHeld).toBe(true); expect(s.poll().passHeld).toBe(true);
    s.feed({ t: 'button', btn: 'A', pressed: false }); expect(s.poll().passHeld).toBe(false);
    s.feed({ t: 'button', btn: 'A', pressed: true, src: 'space' }); expect(s.poll().passHeld).toBe(false);
  });
});

describe('the lob and the bounce fly their own arcs and are taken by their own rules', () => {
  const FROM = new Vector3(0, 1.15, 0), TO = new Vector3(0, 1.2, 6);
  const flyAll = (f: PassFlight): { ys: number[]; ks: number[]; end: Vector3; sec: number } => {
    const ball = FROM.clone(); const ys: number[] = [], ks: number[] = []; let sec = 0;
    for (let i = 0; i < 300; i++) { const done = f.step(1 / 60, ball); sec += 1 / 60; ys.push(ball.y); ks.push(f.progress01); if (done) break; }
    return { ys, ks, end: ball.clone(), sec };
  };
  it('the lob pass clears a standing man\'s reach in its middle, comes down to the catcher, and is slower than a chest pass', () => {
    const lob = new PassFlight(); lob.start(FROM, TO, 'lob', LOB_PASS_SPEED_MPS / PASS_SPEED.lob, { variant: 'lobPass', apexM: LOB_PASS_APEX_M });
    expect(lob.variant).toBe('lobPass');
    const r = flyAll(lob);
    expect(Math.max(...r.ys)).toBeGreaterThan(reachTop({ x: 0, z: 0, jumpAge: Infinity, handsUp: true }) + 0.5);
    expect(r.end.y).toBeCloseTo(TO.y, 5); expect(r.end.z).toBeCloseTo(TO.z, 5);
    const chest = new PassFlight(); chest.start(FROM, TO, 'chest', 1); const c = flyAll(chest);
    expect(r.sec).toBeGreaterThan(c.sec * 1.5);
  });
  it('the alley-oop lob and every pass started without options fly exactly as before', () => {
    const a = new PassFlight(); a.start(FROM, TO, 'lob', 1);
    expect(a.variant).toBe('auto');
    const ball = FROM.clone(); a.step(0.1, ball);
    const k = 0.1 / Math.max(0.14, Vector3.Distance(FROM, TO) / PASS_SPEED.lob);
    expect(ball.y).toBeCloseTo(FROM.y + (TO.y + 1.3 - FROM.y) * k + Math.sin(k * Math.PI) * 1.4, 6);
  });
  it('the bounce pass dips to the floor at its middle', () => {
    const b = new PassFlight(); b.start(FROM, TO, 'bounce', 1, { variant: 'bouncePass' });
    expect(Math.min(...flyAll(b).ys)).toBeLessThan(0.2);
  });
  it('a lob above the reach is over everyone; coming down to the catch a man within the catch radius takes it', () => {
    const man = [{ x: 0.3, z: 3, live: true }];
    expect(variantPicker('lobPass', 0.5, { x: 0, y: 3.1, z: 3 }, man)).toBe(-1);
    const near = [{ x: LOB_CATCH_PICK_M - 0.1, z: 5.8, live: true }];
    expect(LOB_CATCH_PICK_M).toBeGreaterThan(CHEST_PICK_M);
    expect(variantPicker('lobPass', 0.9, { x: 0, y: 1.6, z: 5.8 }, near)).toBe(0);
    expect(variantPicker('lobPass', 0.9, { x: 0, y: 1.6, z: 5.8 }, [{ ...near[0], live: false }])).toBe(-1);
  });
  it('a bounce gets under a hand the chest pass would meet: only a man right on its line takes it', () => {
    const hand = [{ x: 0.6, z: 3, live: true }];
    expect(0.6).toBeLessThan(CHEST_PICK_M);   // the chest pass's man takes this one
    expect(variantPicker('bouncePass', 0.5, { x: 0, y: 0.6, z: 3 }, hand)).toBe(-1);
    expect(variantPicker('bouncePass', 0.5, { x: 0, y: 0.6, z: 3 }, [{ x: BOUNCE_PICK_M - 0.1, z: 3, live: true }])).toBe(0);
  });
});

describe('3v3 wiring (ThreeVThreeMode)', () => {
  const src = readFileSync('lib/babylon/modes/ThreeVThreeMode.ts', 'utf8');
  it('the press goes through the reader only with the switch on; off, the press throws on its own frame as before', () => {
    expect(src).toMatch(/const variantsOn = passVariantsOn\(\);/);
    expect(src).toMatch(/passGesture\.step\(!!meIntent\.pass, !!meIntent\.passHeld, performance\.now\(\)\)/);
    expect(src).toMatch(/variantsOn \? passPress !== null : \(meIntent\.pass && !meIntent\.passFake\)/);
  });
  it('with the switch on, a hold no longer sells the pass fake (the hold is the lob)', () => {
    expect(src).toMatch(/&& meIntent\.passFake && passFakeCooldown <= 0 && !variantsOn\)/);
  });
  it('a chosen pass is picked by its own rule; the auto chest pass keeps its 0.8 m', () => {
    expect(src).toMatch(/variantPicker\(variantNow, passFlight\.progress01, ball\.position/);
    expect(src).toMatch(/< \(slingPass \? SLING\.pickM : 0\.8\)\)/);
  });
});

describe('the pass variant knobs', () => {
  it('each knob\'s default is the module\'s constant, in the passing group', () => {
    const pairs: [string, number][] = [
      ['hoops.passVariantsOn', PV.PASS_VARIANTS_ON], ['hoops.passLobHoldMs', PV.PASS_LOB_HOLD_MS], ['hoops.passDoubleTapMs', PV.PASS_DOUBLE_TAP_MS],
      ['hoops.lobPassSpeedMps', PV.LOB_PASS_SPEED_MPS], ['hoops.lobPassApexM', PV.LOB_PASS_APEX_M], ['hoops.lobCatchFrom01', PV.LOB_CATCH_FROM_01],
      ['hoops.lobCatchPickM', PV.LOB_CATCH_PICK_M], ['hoops.bouncePassSpeedMps', PV.BOUNCE_PASS_SPEED_MPS], ['hoops.bouncePickM', PV.BOUNCE_PICK_M],
    ];
    for (const [id, v] of pairs) { expect(FEEL_KNOB_BY_ID.get(id)?.def, id).toBe(v); expect(FEEL_KNOB_BY_ID.get(id)?.group, id).toBe('Hoops · passing'); }
    expect(PV.BOUNCE_PASS_SPEED_MPS).toBe(PASS_SPEED.bounce);
  });
});
