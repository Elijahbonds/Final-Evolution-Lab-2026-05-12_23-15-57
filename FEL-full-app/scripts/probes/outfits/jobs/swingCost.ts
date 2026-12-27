// THE TAILORED SKIRT'S SWING: WHAT IT COSTS AND WHETHER IT HOLDS (docs/OUTFITS.md §9 "Swing"). The game's renderer on the Closet's
// stage, the outfit worn with closet.outfitSwing on, a run played. Per body and tier: the swing's own time per frame (the solver and
// the swing bones' matrices, timed inside the private skeleton) with the CPU slowed 4x (CDP), how far the points got from the
// tailored shape, the worst link stretch, and how often it had to reset.
//   JOB=swingCost OUT=<dir> [BODIES=male,female] [TIERS=desktop,mobile] [THROTTLE=4] npx tsx scripts/probes/outfits/rig.mts
import type { Ctx } from '../ctx';
import { OUTFITS } from '@/lib/outfits/registry';
import { lookFor } from '../look';
export async function run(c: Ctx): Promise<unknown> {
  const o = OUTFITS.find((x) => x.id === (process.env.ONLY ?? 'adventurer_first'))!, rate = Number(process.env.THROTTLE ?? 4), out: unknown[] = [];
  for (const tier of (process.env.TIERS ?? 'desktop,mobile').split(',') as ('desktop' | 'mobile')[]) for (const body of (process.env.BODIES ?? 'male,female').split(',') as ('male' | 'female')[]) {
    const page = await c.open({ w: 480, h: 640, tier, feel: { 'closet.tailored': 1, 'closet.outfitSwing': 1 } });
    await c.of(page, 'load', body === 'male' ? 'kit-male' : 'kit-female');
    await c.of(page, 'wear', lookFor(o, body, null, true)); await c.of(page, 'frames', 60);
    const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    const row: Record<string, unknown> = { body, tier, throttle: rate };
    for (const clip of ['idle_stand', 'run', 'jumpshot']) {
      await c.of(page, 'run', clip, 6);
      row[clip] = await page.evaluate(async () => {
        const of = (window as unknown as { __OF: { scene: { meshes: { metadata?: { felTailoredSwing?: { lastMs: number; frames: number; sim: { n: number; pos: Float32Array; shape0: Float32Array; pin0: Float32Array; parent: Int32Array; chainOf: Int32Array; resets: number } } | null } | null }[] }; step(n: number): Promise<void> } }).__OF;
        const rig = of.scene.meshes.map((m) => m.metadata?.felTailoredSwing).find((r) => !!r);
        if (!rig) return 'no swing';
        const ms: number[] = []; let off = 0, stretch = 0; const r0 = rig.sim.resets, f0 = rig.frames;
        for (let f = 0; f < 60; f++) {
          await of.step(1); ms.push(rig.lastMs);
          const s = rig.sim;
          for (let p = 0; p < s.n; p++) {     // (no helper functions in here: the page has no __name for tsx's wrapped arrows)
            const i = p * 3, q = s.parent[p], c = s.chainOf[p] * 3, P = s.pos, S = s.shape0, A = s.pin0;
            off = Math.max(off, Math.hypot(P[i] - S[i], P[i + 1] - S[i + 1], P[i + 2] - S[i + 2]));
            const len = q < 0 ? Math.hypot(S[i] - A[c], S[i + 1] - A[c + 1], S[i + 2] - A[c + 2]) : Math.hypot(S[i] - S[q * 3], S[i + 1] - S[q * 3 + 1], S[i + 2] - S[q * 3 + 2]);
            const now = q < 0 ? Math.hypot(P[i] - A[c], P[i + 1] - A[c + 1], P[i + 2] - A[c + 2]) : Math.hypot(P[i] - P[q * 3], P[i + 1] - P[q * 3 + 1], P[i + 2] - P[q * 3 + 2]);
            stretch = Math.max(stretch, Math.abs(now - len) / len);
          }
        }
        ms.sort((a, b) => a - b);
        return { pin: [rig.sim.pin0[0], rig.sim.pin0[1], rig.sim.pin0[2]].map((v) => +v.toFixed(3)), chain0: Array.from(rig.sim.pos.subarray(0, 9)).map((v) => +v.toFixed(3)), shape0: Array.from(rig.sim.shape0.subarray(0, 9)).map((v) => +v.toFixed(3)), points: rig.sim.n, frames: rig.frames - f0, msMedian: +ms[30].toFixed(3), msP95: +ms[56].toFixed(3), msMax: +ms[59].toFixed(3), furthestFromShapeM: +off.toFixed(3), worstStretch: +stretch.toFixed(3), resets: rig.sim.resets - r0 };
      });
    }
    console.log(JSON.stringify(row)); out.push(row);
    await page.context().close();
  }
  return out;
}
