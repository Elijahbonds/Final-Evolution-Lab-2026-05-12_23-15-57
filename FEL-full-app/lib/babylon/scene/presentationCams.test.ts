// lane/variety-presentation (2026-12-08): the presentation shots — the intro's close-up end (0 = the shot as before, to the number), its
// blur and grade timing, the celebration's path and gate, the broadcast grade's blend.
import { describe, expect, it } from 'vitest';
import { HERO_CLOSE, HERO_SHOT, INTRO, introPose, type ShotPose } from './broadcastShots';
import {
  BROADCAST_CURVES, CELEBRATE_SEC, CELEBRATE_SHOT, PRES_EASE_IN_S, PRES_MODES,
  blendCurve, celebrationPose, celebrationPresK, introCloseUp, introPresK, wantsCelebration,
} from './presentationCams';

const subject = { x: 1, y: 0, z: 2 }, back = { x: 0, y: 0, z: -1 };
const dist = (p: ShotPose) => Math.hypot(p.pos.x - subject.x, p.pos.z - subject.z);

describe('the intro close-up', () => {
  it('closeUp 0 is the walk-in exactly as before, at every moment', () => {
    for (let t = 0; t < INTRO.craneSec + INTRO.heroSec + 0.5; t += 0.05) {
      expect(introPose('walkIn', t, subject, back, 0)).toEqual(introPose('walkIn', t, subject, back));
    }
  });

  it('the crane is untouched; the player shot starts where it did and ends on the face, the same length', () => {
    const mid = INTRO.craneSec * 0.5;
    expect(introPose('walkIn', mid, subject, back, 1)).toEqual(introPose('walkIn', mid, subject, back, 0));
    const start = introPose('walkIn', INTRO.craneSec + 1e-6, subject, back, 1) as ShotPose;
    expect(dist(start)).toBeCloseTo(HERO_SHOT.r0, 3);
    const end = introPose('walkIn', INTRO.craneSec + INTRO.heroSec - 1e-6, subject, back, 1) as ShotPose;
    expect(dist(end)).toBeCloseTo(HERO_CLOSE.r1, 2);
    expect(end.target.y - subject.y).toBeCloseTo(HERO_CLOSE.targetH1, 2);
    expect(end.fov!).toBeCloseTo(HERO_CLOSE.fovRad1, 2);
    expect(introPose('walkIn', INTRO.craneSec + INTRO.heroSec + 0.01, subject, back, 1)).toBe('play');   // the same hand-over moment
    // the control: today's shot ends further out
    expect(dist(introPose('walkIn', INTRO.craneSec + INTRO.heroSec - 1e-6, subject, back, 0) as ShotPose)).toBeCloseTo(HERO_SHOT.r1, 2);
    // never inside the body (an arm's length of room at the closest)
    expect(HERO_CLOSE.r1).toBeGreaterThan(1.2);
  });

  it('the close-up films the side the player faces when the director knows it; without it, the old side', () => {
    const tEnd = INTRO.craneSec + INTRO.heroSec - 1e-6;
    // the play camera behind at -z: "away from it" is +z; the player faces -z (toward the camera side, e.g. back down the court)
    const faced = introPose('walkIn', tEnd, subject, back, 1, { x: 0, y: 0, z: -2 }) as ShotPose;
    expect(faced.pos.z).toBeLessThan(subject.z);   // in front of the face, not behind the head
    const unknown = introPose('walkIn', tEnd, subject, back, 1, null) as ShotPose;
    expect(unknown.pos.z).toBeGreaterThan(subject.z);
    // closeUp 0 ignores the face: the shot as before
    expect(introPose('walkIn', tEnd, subject, back, 0, { x: 0, y: 0, z: -2 })).toEqual(introPose('walkIn', tEnd, subject, back));
  });

  it('only the hoops modes push in; another walk-in mode keeps its shot', () => {
    expect(introCloseUp('threevthree')).toBe(1);
    expect(introCloseUp('velocitykart')).toBe(0);
    expect(introCloseUp('surf')).toBe(0);
  });

  it('the blur and grade: none over the crane, in over the player shot, out with the letterbox or a skip', () => {
    expect(introPresK('walkIn', INTRO.craneSec * 0.9)).toBe(0);
    expect(introPresK('walkIn', INTRO.craneSec + PRES_EASE_IN_S + 0.1)).toBeCloseTo(1, 5);
    expect(introPresK('walkIn', INTRO.craneSec + INTRO.heroSec - INTRO.outSec / 2)).toBeCloseTo(0.5, 2);
    expect(introPresK('walkIn', INTRO.craneSec + INTRO.heroSec + 0.01)).toBe(0);
    expect(introPresK('walkIn', INTRO.craneSec + 0.6, INTRO.skipSec)).toBe(0);
    expect(introPresK('establish', INTRO.craneSec + 0.3)).toBe(0);
  });
});

describe('the celebration', () => {
  it('orbits in from a chest-high three-quarter to the face, never closer than 2 m, over CELEBRATE_SEC', () => {
    const front = { x: 0, y: 0, z: 3 };
    const a = celebrationPose(0, subject, front), b = celebrationPose(CELEBRATE_SEC, subject, front);
    const r = (p: { pos: { x: number; z: number } }) => Math.hypot(p.pos.x - subject.x, p.pos.z - subject.z);
    expect(r(a)).toBeCloseTo(CELEBRATE_SHOT.r0, 5); expect(r(b)).toBeCloseTo(CELEBRATE_SHOT.r1, 5);
    for (let t = 0; t <= CELEBRATE_SEC; t += 0.1) expect(r(celebrationPose(t, subject, front))).toBeGreaterThanOrEqual(CELEBRATE_SHOT.r1 - 1e-9);
    expect(b.target.y).toBeCloseTo(CELEBRATE_SHOT.target1); expect(b.fov).toBeCloseTo(CELEBRATE_SHOT.fov1);
    // it stands in FRONT of the winner (the camera is on the side the toes point to)
    for (const t of [0, CELEBRATE_SEC / 2, CELEBRATE_SEC]) expect(celebrationPose(t, subject, front).pos.z).toBeGreaterThan(subject.z);
    expect(celebrationPresK(0)).toBe(0); expect(celebrationPresK(1)).toBe(1);
  });

  it('a WIN in the 1v1 / 3v3 only — never a loss, reduced motion, an agent run, the switch off, or a phone at 1', () => {
    const base = { modeId: 'onevone', outcome: 'WIN', tier: 'desktop', travel: true, agentRun: false, level: 2 };
    expect(wantsCelebration(base)).toBe(true);
    expect(wantsCelebration({ ...base, modeId: 'threevthree' })).toBe(true);
    expect(wantsCelebration({ ...base, outcome: 'LOSS' })).toBe(false);
    expect(wantsCelebration({ ...base, travel: false })).toBe(false);
    expect(wantsCelebration({ ...base, agentRun: true })).toBe(false);
    expect(wantsCelebration({ ...base, level: 0 })).toBe(false);
    expect(wantsCelebration({ ...base, modeId: 'karate' })).toBe(false);
    expect(wantsCelebration({ ...base, tier: 'mobile', level: 1 })).toBe(false);
    expect(wantsCelebration({ ...base, tier: 'mobile', level: 2 })).toBe(true);
    expect([...PRES_MODES].sort()).toEqual(['onevone', 'threevthree']);
  });
});

describe('the broadcast grade', () => {
  it('k 0 is the mood\'s value, k 1 the broadcast\'s; hues go the short way round', () => {
    expect(blendCurve('globalSaturation', 6, 0)).toBe(6);
    expect(blendCurve('globalSaturation', 6, 1)).toBe(BROADCAST_CURVES.globalSaturation);
    expect(blendCurve('shadowsHue', 350, 0.5)).toBeCloseTo(350 - (350 - BROADCAST_CURVES.shadowsHue) / 2, 5);   // 350 → 212: down 138, not up 222
    expect(blendCurve('highlightsHue', 10, 1)).toBeCloseTo(BROADCAST_CURVES.highlightsHue, 5);
    const h = blendCurve('shadowsHue', 230, 0.5); expect(h).toBeGreaterThan(212); expect(h).toBeLessThan(230);
  });
});
