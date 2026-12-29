// lane/perf-carry (coast_zone phone row): the REAL Coast page (../coast-islands/zone-entry.ts) plus
//   &drive=<x>,<z>   once playing, the player runs to that point (CoastZoneMode.coastProbeDrive), e.g. 85,19 = the Landing's gate ring
//   window.__inv()   what the frame holds: every GPU texture (url, size, format, bytes as PerfMonitor counts them), and the
//                    frames with the most draws / active meshes since window.__track() was called, with their active meshes by name
// Built by ./coast-build.mjs; driven by ./coast-inv.mts. Nothing here ships.
import '../coast-islands/zone-entry';
import type { Scene } from '@babylonjs/core';
import { coastProbeDrive } from '@/lib/babylon/modes/CoastZoneMode';
import { gpuTextureBytes } from '@/lib/babylon/core/textureBytes';

const W = window as unknown as Record<string, unknown>;
const q = new URLSearchParams(window.location.search);
const drive = (q.get('drive') ?? '').split(',').map(Number);
const poll = setInterval(() => {
  if (W.__phase !== 'playing') return;
  clearInterval(poll);
  if (drive.length === 2 && drive.every(Number.isFinite)) coastProbeDrive({ x: drive[0], z: drive[1] });
}, 100);

const scene = (): Scene => (window as unknown as { __FEL_DEV__: { scene: Scene } }).__FEL_DEV__.scene;
const base = (n: string) => n.replace(/(_c\d+|_pk\d+|\.\d+|_\d+|#\d+)+$/g, '').replace(/\d+$/, '#');
let worst = { draws: -1, meshes: -1, atDraws: [] as string[], atMeshes: [] as string[], drawsCam: '', meshesCam: '' };
let tracked = false;
W.__track = (): string => {
  const sc = scene();
  if (tracked) { worst = { draws: -1, meshes: -1, atDraws: [], atMeshes: [], drawsCam: '', meshesCam: '' }; return 'reset'; }
  tracked = true; const engine = sc.getEngine() as unknown as { _drawCalls: { current: number } };
  worst = { draws: -1, meshes: -1, atDraws: [], atMeshes: [], drawsCam: '', meshesCam: '' };
  const log: string[] = []; W.__mergeLog = log; let last = '';
  const bmr = (sc as unknown as { __felBodyMerge?: { stats(): { builds: number; dissolves: number; swapped: number; lastDissolve: string } } }).__felBodyMerge;
  sc.onAfterRenderObservable.add(() => {
    const st = bmr?.stats(); const k = st ? `${st.builds}/${st.dissolves}/${st.swapped}` : 'none';
    if (k !== last && log.length < 60) { last = k; log.push(`${Math.round(performance.now())} b/d/s ${k} ${st ? String(st.lastDissolve).slice(0, 70) : ''}`); }
    const d = engine._drawCalls.current, act = sc.getActiveMeshes(), n = act.length;
    const cam = sc.activeCamera ? `${sc.activeCamera.globalPosition.x.toFixed(0)},${sc.activeCamera.globalPosition.z.toFixed(0)}` : '';
    if (d > worst.draws) { worst.draws = d; worst.drawsCam = cam; worst.atDraws = act.data.slice(0, n).map((m) => m.name); }
    if (n > worst.meshes) { worst.meshes = n; worst.meshesCam = cam; worst.atMeshes = act.data.slice(0, n).map((m) => m.name); }
  });
  return 'ok';
};
const group = (names: string[]) => { const g: Record<string, number> = {}; for (const x of names) g[base(x)] = (g[base(x)] ?? 0) + 1; return Object.entries(g).sort((a, b) => b[1] - a[1]); };
W.__inv = () => {
  const sc = scene();
  const cache = (sc.getEngine() as unknown as { _internalTexturesCache: { url: string; width: number; height: number; format: number; generateMipMaps: boolean; isCube: boolean; is3D: boolean; depth: number; source: number; _references?: number }[] })._internalTexturesCache;
  const RT = new Set([5, 6, 12, 14]);
  const tex = cache.filter((t) => !RT.has(t.source)).map((t) => {
    const users = sc.textures.filter((x) => (x as unknown as { _texture?: unknown })._texture === t).map((x) => x.name).slice(0, 3);
    return { url: String(t.url || '').replace(/^data:([^;,]{0,40}).*$/, 'data:$1').slice(-90), users, w: t.width, h: t.height, f: t.format, mips: t.generateMipMaps, mb: +(gpuTextureBytes(t) / 1048576).toFixed(3) };
  }).sort((a, b) => b.mb - a.mb);
  const bm = (sc as unknown as { __felBodyMerge?: { stats(): unknown } }).__felBodyMerge;
  const merged = sc.meshes.filter((m) => m.name.startsWith('__felBody_')).map((m) => `${m.name.slice(0, 40)}:${m.isEnabled() ? 'on' : 'off'}`);
  return { merge: bm ? bm.stats() : null, merged, mergeLog: W.__mergeLog ?? [], gpuMb: +tex.reduce((a, t) => a + t.mb, 0).toFixed(2), n: tex.length, tex, worst: { draws: worst.draws, drawsCam: worst.drawsCam, meshes: worst.meshes, meshesCam: worst.meshesCam, atDraws: group(worst.atDraws), atMeshes: group(worst.atMeshes) } };
};
