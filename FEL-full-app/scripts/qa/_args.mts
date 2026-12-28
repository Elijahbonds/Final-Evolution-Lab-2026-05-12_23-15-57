// scripts/qa/_args.mts — the QA gate scripts' shared bits: `--name value` arguments, the outbox root, a clear way to stop.
// (quality pass 8, plan Phase 10; docs/QA-GATE-RUNBOOK.md)
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

/** `--name value` and `--flag` (true). Positional words are in `_`. */
export function parseArgs(argv: readonly string[]): { _: string[]; [k: string]: string | boolean | string[] } {
  const out: { _: string[]; [k: string]: string | boolean | string[] } = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { out._.push(a); continue; }
    const eq = a.indexOf('=');
    if (eq > 0) { out[a.slice(2, eq)] = a.slice(eq + 1); continue; }
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) out[a.slice(2)] = true;
    else { out[a.slice(2)] = next; i++; }
  }
  return out;
}

export const str = (v: unknown, def = ''): string => (typeof v === 'string' ? v : def);
export const numArg = (v: unknown, def: number): number => { const n = typeof v === 'string' ? Number(v) : NaN; return Number.isFinite(n) ? n : def; };

/** Deliverables live outside the repo (the owner's rule): ~/Claude/outbox/qa-gate, or QA_GATE_OUT. */
export function outRoot(): string {
  return resolve(process.env.QA_GATE_OUT ?? join(homedir(), 'Claude', 'outbox', 'qa-gate'));
}

/** The app folder (this file is scripts/qa/_args.mts). */
export const APP_DIR = resolve(new URL('../..', import.meta.url).pathname);

/** Stop with a message and an exit code. 3 = the run could not start (usage, a missing tool); never a verdict. */
export function stop(message: string, code = 3): never {
  console.error(message);
  process.exit(code);
}

/** A lib/*.ts module imported from an .mts script arrives as CommonJS under tsx (the package is not "type": "module"): its
 *  exports sit on `default`. `import * as ns` + this reads them either way (scripts/probes/_perf-sweep.mts does the same). */
export function cjs<T>(ns: T): T { return ((ns as unknown as { default?: T }).default ?? ns); }
