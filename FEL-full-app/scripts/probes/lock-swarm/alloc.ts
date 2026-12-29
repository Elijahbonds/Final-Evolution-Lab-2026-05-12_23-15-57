// lane/lock-swarm: WHO allocates in a step of the Adventure, with n enemies that never fall: V8's sampling heap profiler, by function.
//   npx tsx scripts/probes/lock-swarm/alloc.ts [n=10] [sec=30] [cpu=1] [top=14] [combat.swarm=1 ...]     cpu=1: where the time goes instead
import { Session } from 'node:inspector';
import { makeCrowd } from './crowd';
const { arg, step, n, knobs } = makeCrowd(process.argv.slice(2));
const sec = Number(arg.get('sec') ?? 30), cpu = arg.get('cpu') === '1', top = Number(arg.get('top') ?? 14);
for (let i = 0; i < 1800; i++) step();
const s = new Session(); s.connect();
const post = (m: string, p?: object): Promise<Record<string, unknown>> => new Promise((ok, no) => s.post(m, p as never, (e: Error | null, r: unknown) => (e ? no(e) : ok(r as Record<string, unknown>))));
interface N { callFrame: { functionName: string; url: string; lineNumber: number }; selfSize?: number; children?: N[]; hitCount?: number }
const by = new Map<string, number>(); let all = 0;
const add = (f: N['callFrame'], v: number): void => { if (!v) return; const k = `${f.functionName || '(anon)'} ${f.url.split('/').slice(-2).join('/')}:${f.lineNumber + 1}`; by.set(k, (by.get(k) ?? 0) + v); all += v; };
void (async () => {
  if (cpu) { await post('Profiler.enable'); await post('Profiler.setSamplingInterval', { interval: 100 }); await post('Profiler.start'); }
  else await post('HeapProfiler.startSampling', { samplingInterval: 256, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
  for (let i = 0; i < sec * 60; i++) step();
  if (cpu) { const { profile } = await post('Profiler.stop') as { profile: { nodes: N[] } }; for (const q of profile.nodes) add(q.callFrame, q.hitCount ?? 0); }
  else { const { profile } = await post('HeapProfiler.stopSampling') as { profile: { head: N } }; const walk = (q: N): void => { add(q.callFrame, q.selfSize ?? 0); q.children?.forEach(walk); }; walk(profile.head); }
  const f = cpu ? 0.1 / (sec * 60) : 1 / (sec * 60 * 1024);
  console.log(`${knobs} n=${n}: ${(all * f).toFixed(3)} ${cpu ? 'ms' : 'kB'} a step`);
  for (const [k, v] of [...by].sort((a, b) => b[1] - a[1]).slice(0, top)) console.log(`  ${(v * f).toFixed(3).padStart(8)}  ${k}`);
})();
