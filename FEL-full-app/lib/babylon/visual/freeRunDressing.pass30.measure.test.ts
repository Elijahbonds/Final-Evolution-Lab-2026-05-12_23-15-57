// QUALITY PASS 30 (the proof pass), local leg, 2026-12-28: plan item #55, late dressing, the Free Run pilot.
//
// WHAT THIS IS. A measurement, taken where no screen is to hand: the dressing's own build time on the main thread, in the
// one call the mode makes with perf.lateDressing 0 and in slices with it 1, under node on a NullEngine, with the real clock.
// The runbook (docs/QA-GATE-RUNBOOK.md, "Late dressing") says the saving on READY can be no more than the dressing's own
// build time, and that "if it reads a few milliseconds, the switch saves nothing worth a pop and should stay 0".
//
// WHAT IT IS NOT. It is not a frame on a screen and not a phone. A NullEngine uploads nothing to a GPU, compiles no shader
// and bakes no shadow, and this machine is many times a phone. The number is a FLOOR for the CPU work, on this machine. The
// pop, the hitch on the landing frame, the re-bake and a phone's READY are all still unproven (docs/PASS-LEDGER.md).
//
// The switch is not turned on anywhere: the late builder is called directly. Nothing is asserted about how long it takes
// (a timing bar would only measure the machine); the assertions are that both builds finished whole.
import { describe, expect, it, vi } from 'vitest';
import { FreeCamera, NullEngine, Scene, Vector3 } from '@babylonjs/core';
import { FREERUN_TRACKS } from '../nexus/freeRunTracks';
import { trackPieces } from '../modes/freeRunCourse';
import { tierById } from '../core/FreeRunCore';
import { mountFreeRunDressing, mountFreeRunDressingLate } from './freeRunDressing';
import { LATE_DRESSING, LATE_DRESSING_BUDGET_MS } from '../core/lateDressing';

const scene = () => { const sc = new Scene(new NullEngine()); new FreeCamera('cam', new Vector3(0, 3, -6), sc); return sc; };
const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];
const ms = (n: number) => n.toFixed(2);
const RUNS = 7;

describe('pass 30, #55: what the Free Run dressing costs to build (node, NullEngine: a floor, not a phone)', () => {
  it('the switch still ships 0', () => { expect(LATE_DRESSING).toBe(0); });

  it('measures the one-call build and the sliced build on every track and both tiers', () => {
    vi.spyOn(console, 'info').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const rows: string[] = [];
    let worstWhole = 0, worstStep = 0, worstFrame = 0;
    for (const track of FREERUN_TRACKS) for (const tier of ['desktop', 'mobile']) {
      const pieces = trackPieces(track, tierById(1));
      // warm the code paths once (the first build pays for the JIT, which a player's first build pays too: reported apart)
      const first = scene(); const t0 = performance.now(); const cold = mountFreeRunDressing(first, track.id, pieces, tier); const coldMs = performance.now() - t0;
      const draws = cold.draws, spots = cold.spots; cold.dispose(); first.dispose();
      const whole: number[] = [], lateWork: number[] = [], lateStep: number[] = [], lateFrame: number[] = [], lateFrames: number[] = [];
      for (let k = 0; k < RUNS; k++) {
        const a = scene(); const s0 = performance.now(); const h = mountFreeRunDressing(a, track.id, pieces, tier); whole.push(performance.now() - s0);
        expect(h.draws).toBe(draws); h.dispose(); a.dispose();
        const b = scene();
        const late = mountFreeRunDressingLate(b, track.id, pieces, tier, {}, { budgetMs: LATE_DRESSING_BUDGET_MS });
        let frames = 0;
        while (!late.late.finished) { b.render(); if (++frames > 5000) throw new Error('the queue never ended'); }
        expect(late.late.state).toBe('done'); expect(late.draws).toBe(draws);
        const st = late.late.stats;
        lateWork.push(st.workMs); lateStep.push(st.longestTaskMs); lateFrame.push(st.longestFrameMs); lateFrames.push(st.frames);
        late.dispose(); b.dispose();
      }
      worstWhole = Math.max(worstWhole, median(whole)); worstStep = Math.max(worstStep, median(lateStep)); worstFrame = Math.max(worstFrame, median(lateFrame));
      rows.push(`${track.id.padEnd(12)} ${tier.padEnd(8)} ${String(spots).padStart(3)} props ${String(draws).padStart(3)} draws | one call: first ${ms(coldMs)} ms, then ${ms(median(whole))} ms | sliced: ${ms(median(lateWork))} ms of work over ${median(lateFrames)} frames, longest frame ${ms(median(lateFrame))} ms, longest step ${ms(median(lateStep))} ms`);
    }
    console.log(`[pass30 #55] Free Run dressing build, median of ${RUNS} (node ${process.version}, NullEngine, budget ${LATE_DRESSING_BUDGET_MS} ms a frame)\n${rows.join('\n')}\n[pass30 #55] worst track: one call ${ms(worstWhole)} ms; sliced, the longest frame ${ms(worstFrame)} ms and the longest single step ${ms(worstStep)} ms`);
    expect(rows.length).toBe(FREERUN_TRACKS.length * 2);
  }, 120_000);
});
