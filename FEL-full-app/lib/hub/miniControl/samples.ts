/**
 * MADE-UP SAMPLE SNAPSHOTS for local previews, tests and screenshots. Every number here is invented, and the
 * snapshot is marked sample: true so the page shows a "Sample data" banner. No real machine data is used.
 */
import { MINI_CONTROL_SCHEMA, MINI_CONTROL_SCHEMA_VERSION, type MiniControlSnapshot } from './types';

export type SampleKind = 'normal' | 'below-floor';

export function sampleSnapshot(kind: SampleKind, now: number = Date.now()): MiniControlSnapshot {
  const at = new Date(now - 4000).toISOString();
  const low = kind === 'below-floor';
  return {
    schema: MINI_CONTROL_SCHEMA,
    version: MINI_CONTROL_SCHEMA_VERSION,
    capturedAt: at,
    sample: true,
    host: { name: 'Mac Mini' },
    memory: low
      ? { totalMiB: 24576, usedMiB: 21980, availableMiB: 2596, swapUsedMiB: 3120, pressure: 'warn' }
      : { totalMiB: 24576, usedMiB: 14210, availableMiB: 10366, swapUsedMiB: 0, pressure: 'normal' },
    cpu: low ? { usedPercent: 71.4, cores: 10, loadAvg1: 6.8 } : { usedPercent: 23.6, cores: 10, loadAvg1: 2.1 },
    gpu: low ? { usedPercent: 64, source: 'ioreg' } : { usedPercent: 18, source: 'ioreg' },
    disk: low
      ? { volume: 'Data volume', totalMiB: 460000, freeMiB: 14920 }
      : { volume: 'Data volume', totalMiB: 460000, freeMiB: 31250 },
    model: low
      ? { loaded: 'qwen3-coder', tokensPerSecond: 31.2, tokensPerSecondSource: 'server metrics', serverReachable: true }
      : { loaded: 'qwen3-coder', tokensPerSecond: 42.8, tokensPerSecondSource: 'server metrics', serverReachable: true },
    jobs: low
      ? {
        running: 1, queued: 3, items: [
          { name: 'sample-trailer-render', state: 'running', since: new Date(now - 12 * 60000).toISOString() },
          { name: 'sample-hub-test-run', state: 'queued', since: null },
          { name: 'sample-lane-typecheck', state: 'queued', since: null },
          { name: 'sample-screenshot-capture', state: 'waiting', since: null },
        ],
      }
      : {
        running: 1, queued: 1, items: [
          { name: 'sample-hub-test-run', state: 'running', since: new Date(now - 3 * 60000).toISOString() },
          { name: 'sample-lane-typecheck', state: 'queued', since: null },
        ],
      },
    heavyLock: low
      ? { held: true, holder: 'sample-trailer-render', since: new Date(now - 12 * 60000).toISOString() }
      : { held: false, holder: null, since: null },
    screen: { available: true, capturedAt: at, width: 1280, height: 800 },
  };
}
