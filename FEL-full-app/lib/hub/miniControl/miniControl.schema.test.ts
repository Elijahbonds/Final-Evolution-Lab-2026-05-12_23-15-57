import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, writeFileSync, symlinkSync, utimesSync, mkdirSync, statSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { diskState, parseSnapshot, swapPrecheck } from './schema';
import { sampleSnapshot } from './samples';
import { markViewerPresent, readMiniControl, readScreenImage, sampleKind } from './source';

vi.mock('@/lib/admin/requireAdmin', () => ({
  requireAdmin: async () => ({ role: 'admin', email: process.env.MINI_CONTROL_OWNER_EMAIL }),
}));
beforeEach(() => { vi.stubEnv('MINI_CONTROL_OWNER_EMAIL', ['fixture-owner', 'example.invalid'].join('@')); });
afterEach(() => { vi.unstubAllEnvs(); });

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
    expect(s.jobs.items[0]).toEqual({ name: 'job 1', state: 'queued', since: null });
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
    const env = { NODE_ENV: 'test', HUB_MINI_CONTROL_SNAPSHOT_DIR: dir, MINI_CONTROL_SCREEN_SERVE: '1' };
    expect(await readScreenImage(env)).toBeNull();
    writeFileSync(join(dir, 'screen.jpg'), 'not an image at all');
    expect(await readScreenImage(env)).toBeNull();
    writeFileSync(join(dir, 'screen.jpg'), Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]));
    // A leftover image is not served without a snapshot that marks the screen as available.
    expect(await readScreenImage(env)).toBeNull();
    writeFileSync(join(dir, 'snapshot.json'), JSON.stringify({ ...sampleSnapshot('normal'), sample: false }));
    expect(await readScreenImage(env)).toBeNull(); // no owner viewing
    await markViewerPresent({ ...env, HUB_MINI_CONTROL_ENABLED: '1' });
    expect((await readScreenImage(env))!.contentType).toBe('image/jpeg');
    const off = { ...sampleSnapshot('normal'), sample: false };
    off.screen.available = false;
    writeFileSync(join(dir, 'snapshot.json'), JSON.stringify(off));
    expect(await readScreenImage(env)).toBeNull();
  });
});

describe('Cyber r2: labels, screen expiry and safe file reads', () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
  async function fixture() {
    const dir = mkdtempSync(join(tmpdir(), 'mini-control-r2-'));
    const env = { NODE_ENV: 'test', HUB_MINI_CONTROL_ENABLED: '1', HUB_MINI_CONTROL_SNAPSHOT_DIR: dir, MINI_CONTROL_SCREEN_SERVE: '1' };
    const snap = { ...sampleSnapshot('normal'), sample: false };
    writeFileSync(join(dir, 'snapshot.json'), JSON.stringify(snap));
    writeFileSync(join(dir, 'screen.jpg'), jpeg);
    await markViewerPresent(env);
    const save = () => writeFileSync(join(dir, 'snapshot.json'), JSON.stringify(snap));
    return { dir, env, snap, save };
  }

  it('replaces free text with fixed labels or numbered fallbacks', () => {
    const raw = JSON.parse(JSON.stringify(sampleSnapshot('below-floor')));
    raw.host.name = 'private-person-computer';
    raw.disk.volume = '/Users/private-person/disk';
    raw.jobs.items = [
      { name: 'lane-1.build_2', state: 'queued' },
      { name: 'person@example.com', state: 'queued' },
      { name: 'alice', state: 'queued' },
      { name: ' trailing', state: 'queued' },
      { name: 'line\n', state: 'queued' },
    ];
    raw.heavyLock.holder = 'private holder text';
    const s = parseSnapshot(raw)!;
    expect(s.host.name).toBe('Mac Mini');
    expect(s.disk.volume).toBe('Disk');
    expect(s.jobs.items.map((j) => j.name)).toEqual(['build', 'job 2', 'job 3', 'job 4', 'job 5']);
    expect(s.heavyLock.holder).toBe('held');

    raw.disk.volume = '/System/Volumes/Data';
    raw.heavyLock.holder = 'lane-build';
    expect(parseSnapshot(raw)!.disk.volume).toBe('Data volume');
    expect(parseSnapshot(raw)!.heavyLock.holder).toBe('build');
    raw.disk.volume = '/';
    expect(parseSnapshot(raw)!.disk.volume).toBe('System');
  });

  it('serves real screen frames only when the server screen setting is exactly 1', async () => {
    const f = await fixture();
    const without: Record<string, string> = { ...f.env };
    delete without.MINI_CONTROL_SCREEN_SERVE;
    for (const value of [undefined, '', '0', 'true', ' 1', '1 ']) {
      const env = value === undefined ? without : { ...without, MINI_CONTROL_SCREEN_SERVE: value };
      expect(await readScreenImage(env)).toBeNull();
      expect((await readMiniControl(env)).snapshot!.screen.available).toBe(false);
    }
    expect((await readScreenImage(f.env))!.contentType).toBe('image/jpeg');
    expect((await readMiniControl(f.env)).snapshot!.screen.available).toBe(true);
  });

  it('restricts measurement source fields and lock holders to fixed values', () => {
    const raw = JSON.parse(JSON.stringify(sampleSnapshot('below-floor')));
    raw.gpu.source = 'private text';
    raw.model.tokensPerSecondSource = 'private text';
    raw.heavyLock.holder = 'alice';
    const filtered = parseSnapshot(raw)!;
    expect(filtered.gpu.source).toBeNull();
    expect(filtered.model.tokensPerSecondSource).toBeNull();
    expect(filtered.heavyLock.holder).toBe('held');

    raw.gpu.source = 'ioreg';
    raw.model.tokensPerSecondSource = 'server metrics';
    const fixed = parseSnapshot(raw)!;
    expect(fixed.gpu.source).toBe('ioreg');
    expect(fixed.model.tokensPerSecondSource).toBe('server metrics');
  });

  it('refuses screen frames older than 60 seconds, missing capture times, and expired viewers', async () => {
    const f = await fixture();
    expect((await readScreenImage(f.env))!.contentType).toBe('image/jpeg');

    const old = new Date(Date.now() - 61000);
    f.snap.screen.capturedAt = old.toISOString();
    f.save();
    expect(await readScreenImage(f.env)).toBeNull();
    expect((await readMiniControl(f.env)).snapshot!.screen.available).toBe(false);

    f.snap.screen.capturedAt = null;
    f.save();
    expect(await readScreenImage(f.env)).toBeNull();

    f.snap.screen.capturedAt = new Date(Date.now() + 60000).toISOString();
    f.save();
    expect(await readScreenImage(f.env)).toBeNull();

    f.snap.screen.capturedAt = new Date().toISOString();
    f.save();
    utimesSync(join(f.dir, 'screen.jpg'), old, old);
    expect(await readScreenImage(f.env)).toBeNull();

    const now = new Date();
    utimesSync(join(f.dir, 'screen.jpg'), now, now);
    expect((await readScreenImage(f.env))!.contentType).toBe('image/jpeg');
    const expired = new Date(Date.now() - 16000);
    utimesSync(join(f.dir, 'viewer-heartbeat'), expired, expired);
    expect(await readScreenImage(f.env)).toBeNull();
  });

  it('refuses symbolic links, directories and oversized files', async () => {
    const f = await fixture();
    const target = join(f.dir, 'other');
    writeFileSync(target, jpeg);
    // Keep the original fixture files under different names by using separate fixture directories.
    const g = await fixture();
    const linkDir = join(g.dir, 'links');
    mkdirSync(linkDir);
    symlinkSync(join(f.dir, 'snapshot.json'), join(linkDir, 'snapshot.json'));
    expect((await readMiniControl({ ...f.env, HUB_MINI_CONTROL_SNAPSHOT_DIR: linkDir })).reason).toBe('unreadable');

    const parent = mkdtempSync(join(tmpdir(), 'mini-control-r2-'));
    symlinkSync(f.dir, join(parent, 'dir'));
    expect((await readMiniControl({ ...f.env, HUB_MINI_CONTROL_SNAPSHOT_DIR: join(parent, 'dir') })).reason).toBe('unreadable');

    const screenDir = mkdtempSync(join(tmpdir(), 'mini-control-r2-'));
    const screenEnv = { ...f.env, HUB_MINI_CONTROL_SNAPSHOT_DIR: screenDir };
    writeFileSync(join(screenDir, 'snapshot.json'), JSON.stringify(f.snap));
    symlinkSync(target, join(screenDir, 'screen.jpg'));
    await markViewerPresent(screenEnv);
    expect(await readScreenImage(screenEnv)).toBeNull();

    const h = await fixture();
    writeFileSync(join(h.dir, 'screen.jpg'), Buffer.concat([jpeg, Buffer.alloc(4 * 1024 * 1024)]));
    expect(await readScreenImage(h.env)).toBeNull();
    writeFileSync(join(h.dir, 'snapshot.json'), ' '.repeat(64 * 1024 + 1));
    expect((await readMiniControl(h.env)).reason).toBe('unreadable');

    const d = mkdtempSync(join(tmpdir(), 'mini-control-r2-'));
    mkdirSync(join(d, 'snapshot.json'));
    expect((await readMiniControl({ ...f.env, HUB_MINI_CONTROL_SNAPSHOT_DIR: d })).reason).toBe('unreadable');
  });

  it('writes a private heartbeat and does not follow a heartbeat symbolic link', async () => {
    const f = await fixture();
    expect(statSync(join(f.dir, 'viewer-heartbeat')).mode & 0o777).toBe(0o600);

    const dir = mkdtempSync(join(tmpdir(), 'mini-control-r2-'));
    const env = { ...f.env, HUB_MINI_CONTROL_SNAPSHOT_DIR: dir };
    const missing = join(dir, 'missing');
    symlinkSync(missing, join(dir, 'viewer-heartbeat'));
    await markViewerPresent(env);
    expect(existsSync(missing)).toBe(false);

    const off = mkdtempSync(join(tmpdir(), 'mini-control-r2-'));
    await markViewerPresent({ ...env, HUB_MINI_CONTROL_SNAPSHOT_DIR: off, HUB_MINI_CONTROL_ENABLED: '0' });
    expect(existsSync(join(off, 'viewer-heartbeat'))).toBe(false);
  });
});
