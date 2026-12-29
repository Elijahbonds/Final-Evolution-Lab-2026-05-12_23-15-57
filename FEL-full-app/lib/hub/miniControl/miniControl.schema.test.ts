import { describe, expect, it } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { diskState, parseSnapshot, swapPrecheck } from './schema';
import { sampleSnapshot } from './samples';
import { readMiniControl, readScreenImage, sampleKind } from './source';

describe('snapshot schema', () => {
  it('accepts the sample snapshots unchanged in their key figures', () => {
    const s = parseSnapshot(JSON.parse(JSON.stringify(sampleSnapshot('normal'))));
    expect(s).not.toBeNull();
    expect(s!.disk.freeMiB).toBe(31250);
    expect(s!.model.loaded).toBe('qwen3-coder');
    expect(s!.sample).toBe(true);
  });

  it('refuses anything that is not a version 1 snapshot', () => {
    expect(parseSnapshot(null)).toBeNull();
    expect(parseSnapshot({})).toBeNull();
    expect(parseSnapshot({ ...sampleSnapshot('normal'), version: 2 })).toBeNull();
    expect(parseSnapshot({ ...sampleSnapshot('normal'), capturedAt: 'yesterday-ish' })).toBeNull();
  });

  it('drops bad values to null, unknown models, and strips control characters', () => {
    const raw = JSON.parse(JSON.stringify(sampleSnapshot('normal')));
    raw.cpu.usedPercent = 140;
    raw.memory.usedMiB = -5;
    raw.model.loaded = 'something-else';
    raw.disk.freeMiB = 'lots';
    raw.jobs.items = [{ name: 'bad\u001b[31mname', state: 'exploded' }];
    const s = parseSnapshot(raw)!;
    expect(s.cpu.usedPercent).toBeNull();
    expect(s.memory.usedMiB).toBeNull();
    expect(s.model.loaded).toBeNull();
    expect(s.disk.freeMiB).toBeNull();
    expect(s.jobs.items[0]).toEqual({ name: 'bad[31mname', state: 'queued', since: null });
  });
});

describe('disk floors', () => {
  it('classifies free disk against 16,000 and 24,336 MiB', () => {
    expect(diskState(null)).toBeNull();
    expect(diskState(15999)).toBe('below_heavy_floor');
    expect(diskState(16000)).toBe('below_ship_floor');
    expect(diskState(24335)).toBe('below_ship_floor');
    expect(diskState(24336)).toBe('ok');
  });
});

describe('swap memory pre-check', () => {
  it('counts the loaded model memory as usable, since the swap unloads it first', () => {
    const s = sampleSnapshot('normal');
    const p = swapPrecheck(s);
    expect(p.from).toBe('qwen3-coder');
    expect(p.to).toBe('gemma-4-26b-a4b');
    expect(p.usableMiB).toBe(10366 + 17408);
    expect(p.result).toBe('fits');
  });

  it('reports does_not_fit and unknown honestly', () => {
    const s = sampleSnapshot('normal');
    s.model.loaded = null;
    s.memory.availableMiB = 1000;
    expect(swapPrecheck(s).result).toBe('does_not_fit');
    s.memory.availableMiB = null;
    expect(swapPrecheck(s).result).toBe('unknown');
  });
});

describe('snapshot source', () => {
  it('sample mode is refused in production and for unknown values', () => {
    expect(sampleKind({ NODE_ENV: 'production', HUB_MINI_CONTROL_SAMPLE: 'normal' })).toBeNull();
    expect(sampleKind({ NODE_ENV: 'test', HUB_MINI_CONTROL_SAMPLE: 'yes' })).toBeNull();
    expect(sampleKind({ NODE_ENV: 'test', HUB_MINI_CONTROL_SAMPLE: 'below-floor' })).toBe('below-floor');
  });

  it('reads a snapshot file from the configured directory, and reports missing or broken files', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mini-control-test-'));
    const env = { NODE_ENV: 'test', HUB_MINI_CONTROL_SNAPSHOT_DIR: dir };
    expect((await readMiniControl(env)).reason).toBe('no_snapshot');

    const real = { ...sampleSnapshot('below-floor'), sample: false };
    writeFileSync(join(dir, 'snapshot.json'), JSON.stringify(real));
    const ok = await readMiniControl(env);
    expect(ok.reason).toBe('ok');
    expect(ok.diskState).toBe('below_heavy_floor');
    expect(ok.snapshot!.sample).toBe(false);

    writeFileSync(join(dir, 'snapshot.json'), '{not json');
    expect((await readMiniControl(env)).reason).toBe('unreadable');

    expect((await readMiniControl({ NODE_ENV: 'test', HUB_MINI_CONTROL_SNAPSHOT_DIR: 'relative/dir' })).reason).toBe('no_snapshot');
  });

  it('marks an old snapshot stale', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mini-control-test-'));
    const old = { ...sampleSnapshot('normal', Date.now() - 10 * 60000), sample: false };
    writeFileSync(join(dir, 'snapshot.json'), JSON.stringify(old));
    expect((await readMiniControl({ NODE_ENV: 'test', HUB_MINI_CONTROL_SNAPSHOT_DIR: dir })).stale).toBe(true);
  });

  it('serves only a real JPEG screen file', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mini-control-test-'));
    const env = { NODE_ENV: 'test', HUB_MINI_CONTROL_SNAPSHOT_DIR: dir };
    expect(await readScreenImage(env)).toBeNull();
    writeFileSync(join(dir, 'screen.jpg'), 'not an image at all');
    expect(await readScreenImage(env)).toBeNull();
    writeFileSync(join(dir, 'screen.jpg'), Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]));
    // A leftover image is not served without a snapshot that marks the screen as available.
    expect(await readScreenImage(env)).toBeNull();
    writeFileSync(join(dir, 'snapshot.json'), JSON.stringify({ ...sampleSnapshot('normal'), sample: false }));
    expect((await readScreenImage(env))!.contentType).toBe('image/jpeg');
    const off = { ...sampleSnapshot('normal'), sample: false };
    off.screen.available = false;
    writeFileSync(join(dir, 'snapshot.json'), JSON.stringify(off));
    expect(await readScreenImage(env)).toBeNull();
  });
});
