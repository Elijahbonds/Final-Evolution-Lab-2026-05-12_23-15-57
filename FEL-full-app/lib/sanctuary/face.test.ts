// lane/models-c (models pass phase 5): the face's five names, mixed from the act, and what each does to the mouth and the brows.
import { describe, expect, it } from 'vitest';
import { ART_GROWTH_READS, FACE_NAMES, faceFor, facePose, newFace, newFacePose } from './face';

describe('the creature face (art.growthReads)', () => {
  it('ships off until the phone rows are measured', () => {
    expect(ART_GROWTH_READS).toBe(0);
  });

  it('names the five faces the art brief names, so the art drops into the same calls', () => {
    expect([...FACE_NAMES]).toEqual(['blink', 'happy', 'eat', 'sad', 'surprised']);
  });

  it('each act reads as its own face: eat chews, happy smiles, refuse frowns, notice gasps, sleep shuts the eyes', () => {
    const f = newFace(), p = newFacePose();
    const at = (act: Parameters<typeof faceFor>[0], s: number, tt = 1) => ({ ...facePose(faceFor(act, s, tt, f), p) });
    const idle = at('idle', 0.3);
    expect(idle).toMatchObject({ eyesY: 1, frown: 0, open: 0, arcX: 1, arcY: 1 });
    // eat: the opening moves (chews) and stays open
    const chew = [0.05, 0.1, 0.15, 0.2].map((s) => at('eat', s).open);
    expect(Math.min(...chew)).toBeGreaterThan(0.3);
    expect(Math.max(...chew) - Math.min(...chew)).toBeGreaterThan(0.15);
    // happy: wider and curved up, brows lifted
    const happy = at('happy', 0.2);
    expect(happy.arcX).toBeGreaterThan(1.2); expect(happy.arcY).toBeGreaterThan(1.4); expect(happy.frown).toBe(0); expect(happy.browLift).toBeGreaterThan(0);
    // refuse (sad): the arc turned over, the inner brows up
    const sad = at('refuse', 0.2);
    expect(sad.frown).toBe(1); expect(sad.browTilt).toBeGreaterThan(0.3);
    // notice (surprised): a round opening and high brows at first, then gone
    const gasp = at('notice', 0.1);
    expect(gasp.open).toBeGreaterThan(0.8); expect(gasp.browLift).toBeGreaterThan(happy.browLift);
    expect(at('notice', 1).open).toBe(0);
    // blink: the old timing (every 4.3 s for 0.12 s), and asleep
    expect(at('idle', 0, 4.3 * 3 + 0.05).eyesY).toBeLessThan(0.2);
    expect(at('sleep', 2, 2).eyesY).toBeLessThan(0.2);
  });

  it('every face is a bounded mix (the weights stay in 0..1 over a long run of every act)', () => {
    const f = newFace();
    for (const act of ['wander', 'idle', 'sit', 'sleep', 'notice', 'greet', 'shy', 'eat', 'pet', 'happy', 'refuse', 'train', 'bring'] as const) {
      for (let s = 0; s < 5; s += 0.037) {
        faceFor(act, s, s * 3, f);
        for (const n of FACE_NAMES) { expect(f[n]).toBeGreaterThanOrEqual(0); expect(f[n]).toBeLessThanOrEqual(1); }
      }
    }
  });
});
