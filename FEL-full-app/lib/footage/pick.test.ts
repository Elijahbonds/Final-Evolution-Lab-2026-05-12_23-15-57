import { describe, expect, it } from 'vitest';
import { filmJump, filmSquat } from './fixtures';
import { pickAthlete } from './pick';
import { checkGuide } from './guide';
import { hipCentrePx } from './types';

describe('capture: picking the athlete', () => {
  it('takes the mover, not the seated people the tracker lists first (the trial failure)', () => {
    const { take, truth } = filmJump({ bystanders: 4 });
    const p = pickAthlete(take);
    expect(p.why).toBeNull();
    expect(p.tracked).toBe(take.frames.length);
    expect(p.candidates).toHaveLength(1);
    expect(p.picturesWithOthers).toBe(take.frames.length);
    // every picked frame is the athlete: its hips are where the truth puts them
    p.frames.forEach((f, k) => {
      const [x, y] = hipCentrePx(f.image, take.width, take.height);
      expect(Math.hypot(x - (truth[k].px[23][0] + truth[k].px[24][0]) / 2, y - (truth[k].px[23][1] + truth[k].px[24][1]) / 2)).toBeLessThan(30);
    });
  });
  it('holds the athlete through a squat on the spot and over missed pictures', () => {
    const { take } = filmSquat({ bystanders: 3, missRate: 0.08, seed: 3 });
    const p = pickAthlete(take);
    expect(p.why).toBeNull();
    expect(p.tracked / take.frames.length).toBeGreaterThan(0.85);
    expect(p.candidates).toHaveLength(1);
  });
  it('picks nobody when nobody moves, and lists who the owner could click', () => {
    const { take } = filmSquat({ bystanders: 2 });
    const still = { ...take, frames: take.frames.map((f) => ({ ...f, bodies: f.bodies.slice(0, 2) })) };
    const p = pickAthlete(still);
    expect(p.why).toMatch(/Nobody in the video moves/);
    expect(p.candidates.length).toBe(2);
    expect(p.tracked).toBe(0);
  });
  it('a click on the first picture picks that body, whatever moves', () => {
    const { take } = filmSquat({ bystanders: 2 });
    const still = { ...take, frames: take.frames.map((f) => ({ ...f, bodies: f.bodies.slice(0, 2) })) };
    const target = still.frames[0].bodies[1].image;
    const p = pickAthlete(still, { x: (target[23].x + target[24].x) / 2, y: (target[23].y + target[24].y) / 2 });
    expect(p.why).toBeNull();
    expect(p.tracked).toBe(still.frames.length);
    expect(p.frames[10].image[23].x).toBeCloseTo(still.frames[10].bodies[1].image[23].x, 6);
  });
  it('two movers are two candidates: the take is not guessed at', () => {
    const a = filmJump({ seed: 1 }), b = filmSquat({ seed: 2 });
    const n = Math.min(a.take.frames.length, b.take.frames.length);
    const both = { ...a.take, frames: a.take.frames.slice(0, n).map((f, k) => ({ ...f, bodies: [...f.bodies, ...b.take.frames[k].bodies.map((x) => ({ ...x, image: x.image.map((l) => ({ ...l, x: l.x + 0.3 })) }))] })) };
    const p = pickAthlete(both);
    expect(p.candidates.length).toBe(2);
    expect(checkGuide(both, p).reasons.join(' ')).toMatch(/2 people in the video move/);
  });
});

describe('capture: the guide', () => {
  const reasons = (o: Parameters<typeof filmJump>[0], fps = 60) => { const { take } = filmJump(o, fps); return checkGuide(take, pickAthlete(take)); };
  it('passes a clean 60-a-second take, with people seated behind', () => {
    const g = reasons({ bystanders: 3 });
    expect(g.reasons).toEqual([]);
    expect(g.ok).toBe(true);
    expect(g.facts.standingPx).toBeGreaterThan(500);
  });
  it('refuses a screen recording: half the pictures are repeats', () => {
    const g = reasons({ repeats: true }, 30);
    expect(g.facts.repeatShare).toBeCloseTo(0.5, 1);
    expect(g.reasons.join(' ')).toMatch(/repeats/);
    expect(g.reasons.join(' ')).toMatch(/30 pictures a second/);
  });
  it('refuses 30 pictures a second', () => { expect(reasons({}, 30).reasons.join(' ')).toMatch(/Film at 60 or more/); });
  it('refuses a moving camera', () => { expect(reasons({ panPxPerS: 40 }).reasons.join(' ')).toMatch(/The camera moves/); });
  it('refuses an athlete too small in the picture', () => {
    const { take } = filmJump({});
    const small = { ...take, width: take.width / 2, height: take.height / 2 };
    expect(checkGuide(small, pickAthlete(small)).reasons.join(' ')).toMatch(/pixels tall/);
  });
  it('refuses feet out of the picture or no floor under them', () => {
    const { take } = filmJump({});
    const low = { ...take, frames: take.frames.map((f) => ({ ...f, bodies: f.bodies.map((b) => ({ ...b, image: b.image.map((l) => ({ ...l, y: l.y + 0.1 })) })) })) };
    expect(checkGuide(low, pickAthlete(low)).reasons.join(' ')).toMatch(/feet leave the picture/);
  });
  it('refuses a take with the athlete lost too often', () => { expect(reasons({ missRate: 0.3, seed: 5 }).reasons.join(' ')).toMatch(/athlete was lost/); });
});
