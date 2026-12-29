/**
 * Validates an untrusted snapshot (a file on disk) into a MiniControlSnapshot, and derives the disk state,
 * staleness and the model-swap memory pre-check. Pure functions, no I/O.
 */
import {
  HEAVY_JOB_FLOOR_MIB, MINI_CONTROL_SCHEMA, MINI_CONTROL_SCHEMA_VERSION, MODELS, SHIP_FLOOR_MIB,
  type DiskState, type JobState, type MiniControlSnapshot, type ModelId, type SwapPrecheck,
} from './types';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

function num(v: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): number | null {
  return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null;
}
function int(v: unknown): number | null {
  const n = num(v);
  return n === null ? null : Math.round(n);
}
function str(v: unknown, max = 120): string | null {
  if (typeof v !== 'string') return null;
  // Strip control characters so a collector value can never carry terminal escapes into the page.
  const s = v.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return s.length === 0 ? null : s.slice(0, max);
}
function iso(v: unknown): string | null {
  const s = str(v, 40);
  return s !== null && !Number.isNaN(Date.parse(s)) ? s : null;
}
function bool(v: unknown): boolean | null {
  return typeof v === 'boolean' ? v : null;
}
function oneOf<T extends string>(v: unknown, allowed: readonly T[]): T | null {
  return typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : null;
}
const LABEL = /^[A-Za-z0-9._-]{1,40}$/;
/** Job and lock labels are reduced to a fixed set of categories; the original text is never returned. */
const CATEGORIES: readonly [string, readonly string[]][] = [
  ['tests', ['test', 'tests', 'testing', 'vitest']],
  ['build', ['build', 'builds', 'typecheck', 'compile']],
  ['render', ['render', 'renders', 'trailer']],
  ['capture', ['capture', 'screenshot', 'screenshots']],
  ['model', ['model', 'models', 'mlx', 'qwen', 'gemma']],
  ['release', ['release', 'ship', 'deploy']],
  ['maintenance', ['maintenance', 'cleanup']],
];
function label(v: unknown): string | null {
  if (typeof v !== 'string' || v.length > 40 || !LABEL.test(v)) return null;
  const tokens = v.toLowerCase().split(/[._-]/);
  for (const [name, words] of CATEGORIES) {
    if (tokens.some((t) => words.includes(t))) return name;
  }
  return null;
}
function volumeLabel(v: unknown): string | null {
  if (v === '/System/Volumes/Data' || v === 'Data volume') return 'Data volume';
  if (v === '/' || v === 'System') return 'System';
  return v === null || v === undefined ? null : 'Disk';
}
const sub = (o: Obj, k: string): Obj => (isObj(o[k]) ? (o[k] as Obj) : {});

const MODEL_IDS = Object.keys(MODELS) as ModelId[];
const JOB_STATES: readonly JobState[] = ['running', 'queued', 'waiting'];

/** Returns a clean snapshot, or null when the input is not a version 1 Mini Control snapshot. */
export function parseSnapshot(input: unknown): MiniControlSnapshot | null {
  if (!isObj(input)) return null;
  if (input.schema !== MINI_CONTROL_SCHEMA || input.version !== MINI_CONTROL_SCHEMA_VERSION) return null;
  const capturedAt = iso(input.capturedAt);
  if (capturedAt === null) return null;
  const memory = sub(input, 'memory');
  const cpu = sub(input, 'cpu');
  const gpu = sub(input, 'gpu');
  const disk = sub(input, 'disk');
  const model = sub(input, 'model');
  const jobs = sub(input, 'jobs');
  const lock = sub(input, 'heavyLock');
  const screen = sub(input, 'screen');
  const items = Array.isArray(jobs.items) ? jobs.items : [];
  return {
    schema: MINI_CONTROL_SCHEMA,
    version: MINI_CONTROL_SCHEMA_VERSION,
    capturedAt,
    sample: input.sample === true,
    host: { name: 'Mac Mini' },
    memory: {
      totalMiB: int(memory.totalMiB),
      usedMiB: int(memory.usedMiB),
      availableMiB: int(memory.availableMiB),
      swapUsedMiB: int(memory.swapUsedMiB),
      pressure: oneOf(memory.pressure, ['normal', 'warn', 'critical'] as const),
    },
    cpu: {
      usedPercent: num(cpu.usedPercent, 0, 100),
      cores: int(cpu.cores),
      loadAvg1: num(cpu.loadAvg1, 0, 10000),
    },
    gpu: {
      usedPercent: num(gpu.usedPercent, 0, 100),
      source: oneOf(gpu.source, ['ioreg'] as const),
    },
    disk: {
      volume: volumeLabel(disk.volume),
      totalMiB: int(disk.totalMiB),
      freeMiB: int(disk.freeMiB),
    },
    model: {
      loaded: oneOf(model.loaded, MODEL_IDS),
      tokensPerSecond: num(model.tokensPerSecond, 0, 100000),
      tokensPerSecondSource: oneOf(model.tokensPerSecondSource, ['server metrics'] as const),
      serverReachable: bool(model.serverReachable),
    },
    jobs: {
      running: int(jobs.running),
      queued: int(jobs.queued),
      items: items.slice(0, 20).filter(isObj).map((j, i) => ({
        name: label(j.name) ?? ('job ' + (i + 1)),
        state: oneOf(j.state, JOB_STATES) ?? 'queued',
        since: iso(j.since),
      })),
    },
    heavyLock: {
      held: bool(lock.held),
      holder: bool(lock.held) === true ? (label(lock.holder) ?? 'held') : (lock.holder === null || lock.holder === undefined ? null : (label(lock.holder) ?? 'held')),
      since: iso(lock.since),
    },
    screen: {
      available: screen.available === true,
      capturedAt: iso(screen.capturedAt),
      width: int(screen.width),
      height: int(screen.height),
    },
  };
}

/** ok at or above the ship floor; below_ship_floor under 24,336 MiB; below_heavy_floor under 16,000 MiB. */
export function diskState(freeMiB: number | null): DiskState | null {
  if (freeMiB === null) return null;
  if (freeMiB < HEAVY_JOB_FLOOR_MIB) return 'below_heavy_floor';
  if (freeMiB < SHIP_FLOOR_MIB) return 'below_ship_floor';
  return 'ok';
}

/** A snapshot older than this is shown as stale. */
export const STALE_AFTER_SECONDS = 90;

export function snapshotAgeSeconds(capturedAt: string, now: number = Date.now()): number {
  return Math.max(0, Math.round((now - Date.parse(capturedAt)) / 1000));
}

/**
 * The memory pre-check the swap button would use. The swap unloads the current model before loading the other,
 * so the memory the current model holds counts as usable. Sizes are the approximate figures in MODELS.
 */
export function swapPrecheck(s: MiniControlSnapshot): SwapPrecheck {
  const from = s.model.loaded;
  const to: ModelId = from === 'gemma-4-26b-a4b' ? 'qwen3-coder' : 'gemma-4-26b-a4b';
  const neededMiB = MODELS[to].sizeMiB;
  const avail = s.memory.availableMiB;
  const freed = from ? MODELS[from].sizeMiB : 0;
  const usableMiB = avail === null ? null : avail + freed;
  const result = usableMiB === null ? 'unknown' : usableMiB >= neededMiB ? 'fits' : 'does_not_fit';
  return { from, to, usableMiB, neededMiB, result };
}
