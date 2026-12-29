import { describe, expect, it } from 'vitest';
import { neutralInput, type MoveInput } from '../../babylon/adventure/contracts';
import { CUSHION_STEPS, EDGES, fromB64, InputSteps, MAX_STEPS_HELD, packInput, packSteps, readSteps, toB64, unpackInput } from './wire';

const inp = (o: Partial<MoveInput> = {}): MoveInput => ({ ...neutralInput(), ...o });

describe('a step of buttons in ten bytes', () => {
  it('every button and both sticks survive the trip', () => {
    for (const k of EDGES) {
      const out = inp(); unpackInput(packInput(inp({ [k]: true } as Partial<MoveInput>)), out);
      for (const j of EDGES) expect((out as unknown as Record<string, unknown>)[j as string], `${String(k)} → ${String(j)}`).toBe(j === k);
    }
    const a = inp(); a.move = { x: 0.5, y: -1 }; a.camYaw = -2.5; a.guardHeld = true; a.magicSlot = 2;
    const b = inp(); unpackInput(packInput(a), b);
    expect(b.move.x).toBeCloseTo(0.5, 1); expect(b.move.y).toBeCloseTo(-1, 2); expect(Math.cos(b.camYaw - a.camYaw)).toBeGreaterThan(0.9999);
    expect(b.guardHeld).toBe(true); expect(b.magicSlot).toBe(2);
    expect(packInput(a).length).toBe(10);
  });
  it('packing what was unpacked changes nothing (the page steps what the other page will step)', () => {
    const a = inp(); a.move = { x: 0.337, y: 0.912 }; a.camYaw = 1.2345;
    const p = packInput(a), b = inp(); unpackInput(p, b);
    expect([...packInput(b)]).toEqual([...p]);
  });
  it('text and packets round trip; a broken one is refused', () => {
    const steps = [packInput(inp({ jump: true })), packInput(inp())];
    const r = readSteps(fromB64(toB64(packSteps(4_000_000_000, steps)))!)!;
    expect(r.first).toBe(4_000_000_000); expect(r.steps.map((s) => [...s])).toEqual(steps.map((s) => [...s]));
    expect(readSteps(new Uint8Array([1, 2]))).toBeNull(); expect(fromB64(7 as unknown as string)).toBeNull();
  });
});

describe('the running page’s queue of a person’s steps', () => {
  const step = (jump = false) => packInput(inp({ jump }));
  it('waits for its cushion, then uses one a step, in order, each once', () => {
    const q = new InputSteps(), out = inp();
    q.push(10, [step(), step(true)]); q.take(out);
    expect(q.used).toBe(0);
    q.push(11, [step(true), step()]);   // 11 again: the repeat is not used twice
    let jumps = 0;
    for (let i = 0; i < CUSHION_STEPS; i++) { q.take(out); if (out.jump) jumps++; }
    expect(q.used).toBe(12); expect(jumps).toBe(1);
  });
  it('with nothing new it holds the stick but never presses a button again', () => {
    const q = new InputSteps(), out = inp(), a = inp({ jump: true }); a.move = { x: 1, y: 0 };
    q.push(1, [step(), step(), packInput(a)]);
    for (let i = 0; i < 3; i++) q.take(out);
    expect(out.jump).toBe(true);
    q.take(out);
    expect(out.jump).toBe(false); expect(out.move.x).toBeCloseTo(1, 1); expect(q.starved).toBeGreaterThan(0);
  });
  it('a burst after a stall does not leave the person far behind for good, and loses no press', () => {
    const q = new InputSteps(), out = inp();
    for (let i = 0; i < 40; i += 4) q.push(1 + i, [step(i === 4), step(), step(), step()]);
    let jumps = 0;
    for (let i = 0; i < 60; i++) { q.take(out); if (out.jump) jumps++; }
    expect(q.depth).toBeLessThanOrEqual(MAX_STEPS_HELD); expect(q.used).toBe(40); expect(jumps).toBe(1);
  });
});
