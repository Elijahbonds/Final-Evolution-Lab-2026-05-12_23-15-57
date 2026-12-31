/**
 * MINI CONTROL SNAPSHOT SCHEMA, version 1 (docs/HUB-MINI-CONTROL.md, docs/mini-control-snapshot.schema.json).
 *
 * One snapshot is one read-only picture of the Mac Mini, written by scripts/mini-control/collect.sh and read by the
 * hub. Every measurement may be null when the collector could not read it; the page then says "not reported".
 * Memory and disk are in MiB (1 MiB = 1,048,576 bytes), the same unit as the two disk floors.
 */

export const MINI_CONTROL_SCHEMA = 'fel.mini-control.snapshot';
export const MINI_CONTROL_SCHEMA_VERSION = 1;

/** Below this much free disk, no heavy job starts on the Mini. */
export const HEAVY_JOB_FLOOR_MIB = 16000;
/** Below this much free disk, no ship runs on the Mini. */
export const SHIP_FLOOR_MIB = 24336;

export type ModelId = 'qwen3-coder' | 'gemma-4-26b-a4b';

export interface ModelInfo {
  id: ModelId;
  label: string;
  /** Local port of the model server, when it has one. */
  port: number | null;
  /** Approximate memory the model needs when loaded, in MiB. Used only for the swap pre-check. */
  sizeMiB: number;
}

export const MODELS: Record<ModelId, ModelInfo> = {
  'qwen3-coder': { id: 'qwen3-coder', label: 'Qwen3-Coder (MLX)', port: 11435, sizeMiB: 17408 },
  'gemma-4-26b-a4b': { id: 'gemma-4-26b-a4b', label: 'Gemma 4 26B A4B (MLX, 4-bit)', port: null, sizeMiB: 15360 },
};

export type DiskState = 'ok' | 'below_ship_floor' | 'below_heavy_floor';
export type JobState = 'running' | 'queued' | 'waiting';

export interface MiniControlSnapshot {
  schema: typeof MINI_CONTROL_SCHEMA;
  version: typeof MINI_CONTROL_SCHEMA_VERSION;
  /** ISO 8601 time the collector took the reading. */
  capturedAt: string;
  /** True when the data is made up for previews and screenshots. The page labels it clearly. */
  sample: boolean;
  host: { name: string | null };
  memory: {
    totalMiB: number | null;
    usedMiB: number | null;
    /** Free plus reclaimable memory, in MiB. */
    availableMiB: number | null;
    swapUsedMiB: number | null;
    pressure: 'normal' | 'warn' | 'critical' | null;
  };
  cpu: {
    usedPercent: number | null;
    cores: number | null;
    loadAvg1: number | null;
  };
  gpu: {
    usedPercent: number | null;
    /** How the GPU figure was read, for example 'ioreg'. Never a guess presented as a measurement. */
    source: string | null;
  };
  disk: {
    volume: string | null;
    totalMiB: number | null;
    freeMiB: number | null;
  };
  model: {
    loaded: ModelId | null;
    /** Live generation speed of the loaded model, tokens per second. */
    tokensPerSecond: number | null;
    /** Where tokensPerSecond came from, for example 'server metrics' or 'server log'. */
    tokensPerSecondSource: string | null;
    serverReachable: boolean | null;
  };
  jobs: {
    running: number | null;
    queued: number | null;
    items: { name: string; state: JobState; since: string | null }[];
  };
  heavyLock: {
    held: boolean | null;
    holder: string | null;
    since: string | null;
  };
  screen: {
    available: boolean;
    capturedAt: string | null;
    width: number | null;
    height: number | null;
  };
}

/** What the read-only API returns to the page. */
export interface MiniControlResponse {
  snapshot: MiniControlSnapshot | null;
  /** Why there is no snapshot, when snapshot is null. */
  reason: 'ok' | 'no_snapshot' | 'unreadable';
  diskState: DiskState | null;
  ageSeconds: number | null;
  stale: boolean;
  swapPrecheck: SwapPrecheck | null;
  servedAt: string;
}

export interface SwapPrecheck {
  from: ModelId | null;
  to: ModelId;
  /** Memory available now, plus what the loaded model would give back if it were unloaded first. */
  usableMiB: number | null;
  neededMiB: number;
  result: 'fits' | 'does_not_fit' | 'unknown';
}
