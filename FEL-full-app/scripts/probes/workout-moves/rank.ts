// lane/workout-moves (2026-12-29): the loops on the form list, most-shown first: how many approved exercises show each, and its faults over the limits.
//   npx tsx scripts/probes/workout-moves/rank.ts
import { demoFor } from '../../../lib/library/demo';
import { loadLibraryFiles } from '../../../lib/library/files';
import { FORM_KNOWN } from '../../library-clip-form-allowlist';
import { KNOWN_FAILING } from '../../library-clip-quality-allowlist';
const LIMIT: Record<string, number> = { footSlide: 0.04, handSlide: 0.03, sink: 0.04, floatSec: 0.25, prop: 0.05, over: 10, flip: 30, jerk: 20, kick: 0.3 };
const uses: Record<string, number> = {};
for (const e of loadLibraryFiles()) { if (e.review.status !== 'approved') continue; const d = demoFor(e) as { clip?: string } | null; if (d?.clip) uses[d.clip] = (uses[d.clip] ?? 0) + 1; }
const known = FORM_KNOWN as Record<string, Record<string, number>>, motion = KNOWN_FAILING as Record<string, { fails: readonly string[] }>;
const rows = [...new Set([...Object.keys(known), ...Object.keys(motion)])].map((c) => ({ c, n: uses[c] ?? 0, worst: Math.max(0, ...Object.entries(known[c] ?? {}).map(([k, v]) => v / (LIMIT[k] ?? 1))), f: known[c], m: motion[c]?.fails }));
rows.sort((a, b) => b.n * Math.min(4, b.worst) - a.n * Math.min(4, a.worst) || b.worst - a.worst);
for (const r of rows) console.log(r.c, r.n, r.worst.toFixed(1), JSON.stringify(r.f ?? {}).replace(/"/g, ''), (r.m ?? []).join(','));
