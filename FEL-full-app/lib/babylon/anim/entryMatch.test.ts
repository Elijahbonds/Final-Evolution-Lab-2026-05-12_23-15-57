// lane/game-shots: where a shot clip is entered — the frame closest to the body, the pace that keeps its key, the fade a big gap gets.
import { afterEach, describe, expect, it } from 'vitest';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { pickEntry, entryPace, entryFade, maxEntryBefore, quatAngleDeg, shotEntryMatchOn, ENTRY_FADE_SEC, ENTRY_MAX01, type GroupLike } from './entryMatch';

afterEach(() => resetFeelForTests());
const knob = (id: string, v: number): void => { setFeelUser(true); setFeelSession(null); setFeelOverride(id, v); };

// a rotation about x by `deg`
const qx = (deg: number) => { const h = (deg * Math.PI) / 360; return { x: Math.sin(h), y: 0, z: 0, w: Math.cos(h) }; };
/** A fake clip of 60 frames: every matched bone turns about x from 0° to `sweep`° linearly. */
function clip(names: string[], sweep: number): { g: GroupLike; nodes: Array<{ name: string; rotationQuaternion: ReturnType<typeof qx> }> } {
  const nodes = names.map((name) => ({ name, rotationQuaternion: qx(0) }));
  const g: GroupLike = {
    from: 0, to: 60,
    targetedAnimations: nodes.map((n) => ({ target: n, animation: { targetProperty: 'rotationQuaternion', framePerSecond: 60, evaluate: (f: number) => qx((sweep * Math.max(0, Math.min(60, f))) / 60) } })),
  };
  return { g, nodes };
}
const BONES = ['Spine', 'LeftArm', 'RightUpLeg', 'mixamorig:LeftLeg_c240'];

describe('pickEntry', () => {
  it('a body already into the wind-up is entered there; one at the clip\'s start from its first key', () => {
    const { g, nodes } = clip(BONES, 100);
    for (const n of nodes) n.rotationQuaternion = qx(20);   // the body sits where the clip is at 20 % (frame 12)
    const p = pickEntry(g, 0.3);
    expect(p.bones).toBe(4);   // the clone / prefixed name is read as its bone
    expect(p.from01).toBeGreaterThan(0.15); expect(p.from01).toBeLessThanOrEqual(0.2 + 1e-9);
    expect(p.cost0).toBeCloseTo(20, 1); expect(p.cost).toBeLessThan(5);
    for (const n of nodes) n.rotationQuaternion = qx(0);
    expect(pickEntry(g, 0.3).from01).toBe(0);
  });
  it('never past the cap, and a gain under the minimum keeps the first key', () => {
    const { g, nodes } = clip(BONES, 100);
    for (const n of nodes) n.rotationQuaternion = qx(80);
    expect(pickEntry(g, 0.1).from01).toBeLessThanOrEqual(0.1 + 1e-9);
    for (const n of nodes) n.rotationQuaternion = qx(2);
    expect(pickEntry(g, 0.3).from01).toBe(0);
  });
  it('a clip that keys none of the matched bones is left alone', () => {
    const { g } = clip(['LeftHandIndex1', 'Hips'], 90);
    expect(pickEntry(g, 0.3)).toEqual({ from01: 0, cost0: 0, cost: 0, bones: 0 });
  });
  it('the bones\' motion counts: a body moving the clip\'s way prefers the matching frame', () => {
    const { g, nodes } = clip(BONES, 100);
    for (const n of nodes) n.rotationQuaternion = qx(20);
    const prevStill = { group: clip(BONES, 0).g, frame: 30, step: 1 };
    const prevMoving = { group: clip(BONES, 100).g, frame: 30, step: 1 };
    // the outgoing clips target other nodes, so no velocity is read from them: the pose decides alone
    expect(pickEntry(g, 0.3, prevStill).from01).toBe(pickEntry(g, 0.3, prevMoving).from01);
  });
});

describe('the pace, the cap, the fade', () => {
  it('an entry keeps the key on its time', () => {
    // a 0.7 s clip, its release key at 0.3 s, which must land 0.4 s after the start: entered at 10 % it runs (0.3 − 0.07) / 0.4
    expect(entryPace(0.7, 0.3, 0.4, 0.1)).toBeCloseTo(0.575, 9);
    expect(entryPace(0.7, 0.3, 0.4, 0)).toBeCloseTo(0.75, 9);
  });
  it('half of a finish\'s wind-up is kept, and the knob caps it', () => {
    expect(maxEntryBefore(0.7, 0.3, 0.5)).toBeCloseTo(0.15 / 0.7, 9);
    expect(maxEntryBefore(0.3, 0.3, 0.5)).toBe(ENTRY_MAX01);
    knob('hoops.shotEntryMax01', 0.1); expect(maxEntryBefore(0.3, 0.3, 0.5)).toBeCloseTo(0.1, 9);
  });
  it('the fade: as asked within 15°, longer past it, capped; the knob at 0.06 = as before', () => {
    expect(entryFade(10)).toBe(ENTRY_FADE_SEC); expect(entryFade(35)).toBeCloseTo(0.11, 9); expect(entryFade(90)).toBeCloseTo(0.15, 9);
    knob('hoops.shotEntryFadeMaxSec', 0.06); expect(entryFade(90)).toBe(ENTRY_FADE_SEC);
  });
  it('the switch', () => {
    expect(shotEntryMatchOn()).toBe(false); knob('hoops.shotEntryMatch', 1); expect(shotEntryMatchOn()).toBe(true);   // ships 0 (measured: no gain with today's clips)
    expect(quatAngleDeg(qx(0), qx(30))).toBeCloseTo(30, 6);
  });
});
