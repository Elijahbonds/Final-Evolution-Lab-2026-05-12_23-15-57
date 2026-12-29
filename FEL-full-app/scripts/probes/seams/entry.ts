// lane/travel, world seams: one page that leaves a place and enters the next exactly as the pages do (runMode's disposer, then runMode), so a
// crossing can be timed and weighed without Next. Driven by crossings.mjs. Nothing here ships.
import { EngineStore } from '@babylonjs/core';
import { setAgentRunHooksAllowed } from '@/lib/agentRunHooks';
import { runMode, InputBus } from '@/lib/babylon';
import { MODES } from '@/lib/babylon/modes/registry';

const W = window as unknown as Record<string, unknown>;
setAgentRunHooksAllowed(true);
let stop: (() => void) | null = null;

/** Estimated texture memory of the live engine (MB): four bytes a pixel, a third more with mipmaps, render targets as stored; compressed ones at one byte. */
function weigh(): { textures: number; mb: number; meshes: number; tris: number } {
  const e = EngineStore.LastCreatedEngine, s = EngineStore.LastCreatedScene;
  let bytes = 0, n = 0;
  for (const t of e?.getLoadedTexturesCache() ?? []) {
    const c = (t as unknown as { _compression?: string | null })._compression, cube = t.isCube ? 6 : 1, wide = t.type === 1 ? 4 : t.type === 2 ? 2 : 1;
    n++; bytes += t.width * t.height * (c ? 1 : 4 * wide) * cube * (t.generateMipMaps ? 4 / 3 : 1) * Math.max(1, t.depth || 1);
  }
  const tris = (s?.meshes ?? []).reduce((a, m) => a + (m.getTotalIndices() / 3 || 0), 0);
  return { textures: n, mb: Math.round(bytes / 1048576), meshes: s?.meshes.length ?? 0, tris: Math.round(tris) };
}

/** Leave where you are, enter `mode`: ms to each phase, and the longest the page stood still. */
W.__cross = async (mode: string) => {
  const t0 = performance.now(), at: Record<string, number> = {}; let hang = 0, last = t0, on = true, err = '';
  const beat = () => { const n = performance.now(); hang = Math.max(hang, n - last); last = n; if (on) requestAnimationFrame(beat); };
  requestAnimationFrame(beat);
  stop?.(); stop = null; at.left = performance.now() - t0;
  document.getElementById('c')!.remove();   // a new page has a new canvas
  const c = document.createElement('canvas'); c.id = 'c'; document.body.appendChild(c);
  const bus = new InputBus();
  const live = new Promise<void>((ok) => {
    void runMode(MODES[mode], {
      canvas: c, input: bus, guest: true, onHud: () => {}, resultSink: async () => {},
      onPhase: (p: string, d?: unknown) => {
        at[p] ??= performance.now() - t0;
        if (p === 'ready') setTimeout(() => bus.emit({ t: 'button', btn: 'START', pressed: true }), 50);
        if (p === 'playing' || p === 'countdown') ok();
        if (p === 'error') { err = String(d); ok(); }
      },
    } as never).then((s) => { stop = s; }).catch((e) => { err = String(e); ok(); });
  });
  await live; on = false;
  await new Promise((r) => setTimeout(r, 1500));
  return { mode, ...Object.fromEntries(Object.entries(at).map(([k, v]) => [k, Math.round(v)])), hang: Math.round(hang), ...weigh(), err };
};

/** Build `mode` behind the place that is playing: how the playing place's frames ran meanwhile. */
W.__behind = async (mode: string) => {
  const { StageGate } = await import('@/lib/babylon/core/stageGate');
  const c = document.createElement('canvas'); c.style.visibility = 'hidden'; document.body.insertBefore(c, document.body.firstChild);
  const gate = new StageGate(), bus = new InputBus(), gaps: number[] = []; let last = performance.now(), on = true, err = '';
  const beat = () => { const n = performance.now(); gaps.push(n - last); last = n; if (on) requestAnimationFrame(beat); };
  requestAnimationFrame(beat);
  const t0 = performance.now(); let built = 0; const at: Record<string, number> = {};
  await new Promise<void>((ok) => { void runMode(MODES[mode], { canvas: c, input: bus, guest: true, gate, onHud: () => {}, resultSink: async () => {}, onPhase: (p: string, d?: unknown) => { at[p] ??= Math.round(performance.now() - t0); if (p === 'ready' || p === 'error') { built = performance.now() - t0; if (p === 'error') err = String(d); ok(); } } } as never).catch((e) => { err = String(e); ok(); }); });
  on = false; gaps.sort((a, b) => b - a);
  return { behind: mode, builtMs: Math.round(built), worst: gaps.slice(0, 12).map(Math.round), over100: gaps.filter((g) => g > 100).length, frames: gaps.length, median: Math.round(gaps[gaps.length >> 1]), err };
};
W.__go = true;
