import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CHROME_ENV_KEYS, DEFAULT_CLIP_COUNT, DEFAULT_CLIP_SECONDS, DEFAULT_OUT_ROOT, DEFAULT_SEED, EXIT, HDD_ROOT, SWITCH_ENV,
  assertUnderHdd, assertVolumeReady, buildPlan, checkBaseUrl, chromeLaunchEnv, clipFileName, existingAncestor, fdIsOnHdd,
  isAllowedNavUrl, isOn, isOnHddVolume, isSeparateVolume, isUnderHdd, localDate, mkdirOnHdd, mulberry32,
  parseSeed, prepareOutDir, seededRandomInitScript, unlinkPartialClip,
} from '../../scripts/nightly-clips/nightlyClips.mts';

// NIGHTLY-CLIPS-1: the pure parts of the nightly clip recorder (scripts/nightly-clips). The browser part is smoke-run by
// hand under the heavy lock; what must never regress is decided here with no browser: the switch is off by default and
// a disabled run launches nothing, clips can only ever go under the external drive, and the seed / clip length are
// fixed and bounded.

const on = { [SWITCH_ENV]: '1' };

describe('the switch', () => {
  it('is off unless set to a truthy word', () => {
    for (const v of [undefined, '', '0', 'false', 'off', 'no', 'maybe', ' ']) expect(isOn(v)).toBe(false);
    for (const v of ['1', 'true', 'TRUE', 'on', 'Yes', ' 1 ']) expect(isOn(v)).toBe(true);
  });
  it('a disabled run plans nothing: exit 0, a message, no config', () => {
    const p = buildPlan({});
    expect(p.run).toBe(false);
    if (!p.run) { expect(p.exit).toBe(0); expect(p.message).toMatch(/OFF/); expect(p.message).toMatch(/Nothing was launched or written/); }
  });
  it('is checked before anything else — a disabled run ignores otherwise-bad config', () => {
    const p = buildPlan({ FEL_NIGHTLY_CLIPS_OUT_ROOT: '/tmp/x', FEL_NIGHTLY_CLIPS_SEED: 'nope', FEL_NIGHTLY_CLIPS_MODE: 'zzz' });
    expect(p.run).toBe(false);
    if (!p.run) expect(p.exit).toBe(EXIT.disabled);
  });
  it('the runner script, switch off, exits 0 without launching a browser or touching the drive', () => {
    const run = join(__dirname, '..', '..', 'scripts', 'nightly-clips', 'run.mts');
    expect(existsSync(run)).toBe(true);
    const env = { ...process.env }; delete env[SWITCH_ENV];
    const r = spawnSync(process.execPath, ['--import', 'tsx', run], { env, encoding: 'utf8', timeout: 60_000 });
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/nightly clips are OFF/);
    expect(r.stderr).not.toMatch(/Chrome|drive|dev server/i);
  });
});

describe('the HDD path guard', () => {
  it('accepts only paths strictly inside /Volumes/500GB HDD/', () => {
    expect(isUnderHdd(`${HDD_ROOT}/FEL/nightly-clips/2026-12-04`)).toBe(true);
    expect(isUnderHdd(`${HDD_ROOT}/x`)).toBe(true);
    expect(isUnderHdd(DEFAULT_OUT_ROOT)).toBe(true);
  });
  it('refuses the drive root itself, siblings, the internal disk, relative paths, and `..` escapes', () => {
    for (const p of [
      HDD_ROOT, `${HDD_ROOT}/`, '/Volumes/500GB HDD2/x', '/Volumes/500GB', '/Volumes/Macintosh HD/Users/x', '/Users/elijahbonds/clips', '/tmp/clips',
      '/', '', '   ', 'clips', './clips', '../clips', `${HDD_ROOT}/../Users/elijahbonds`, `${HDD_ROOT}/a/../../tmp`, `${HDD_ROOT}\0/x`,
      '500GB HDD/FEL',
    ]) expect(isUnderHdd(p), JSON.stringify(p)).toBe(false);
  });
  it('assertUnderHdd throws on a refused path and returns the normalised path otherwise', () => {
    expect(() => assertUnderHdd('/tmp/clips')).toThrow(/refusing to write outside/);
    expect(assertUnderHdd(`${HDD_ROOT}/a/./b/../c`)).toBe(`${HDD_ROOT}/a/c`);
  });
  it('honours a different root only when the caller passes one (the CLI never does)', () => {
    expect(isUnderHdd('/tmp/fakehdd/x', '/tmp/fakehdd')).toBe(true);
    expect(isUnderHdd('/tmp/fakehdd', '/tmp/fakehdd')).toBe(false);
  });
  it('a folder named like the drive on the internal disk (same device as /) is not the drive', () => {
    expect(isSeparateVolume(16777234, 16777234)).toBe(false);
    expect(isSeparateVolume(16777234, 16777231)).toBe(true);
    expect(isSeparateVolume(NaN, 1)).toBe(false);
  });
  it('buildPlan refuses an output root off the drive (exit 2) and never falls back to a default', () => {
    for (const root of ['/tmp/clips', '/Users/elijahbonds/Movies', 'relative/dir', HDD_ROOT, `${HDD_ROOT}/../tmp`]) {
      const p = buildPlan({ ...on, FEL_NIGHTLY_CLIPS_OUT_ROOT: root });
      expect(p.run, root).toBe(false);
      if (!p.run) { expect(p.exit).toBe(EXIT.badConfig); expect(p.message).toMatch(/never written to the internal disk/); }
    }
  });
  it('the dated output folder is under the drive: <root>/<YYYY-MM-DD>', () => {
    const p = buildPlan(on, new Date(2026, 11, 4, 3, 0, 0));
    expect(p.run).toBe(true);
    if (p.run) {
      expect(p.config.outDir).toBe(`${HDD_ROOT}/FEL/nightly-clips/2026-12-04`);
      expect(isUnderHdd(p.config.outDir)).toBe(true);
    }
  });
});

describe('seed and clip-length config', () => {
  it('defaults: a fixed seed, 10 s clips, a small clip count, the basketball 1v1 mode', () => {
    expect(DEFAULT_CLIP_SECONDS).toBe(10);
    const p = buildPlan(on, new Date(2026, 11, 4));
    expect(p.run).toBe(true);
    if (p.run) {
      expect(p.config.seed).toBe(DEFAULT_SEED);
      expect(p.config.clipSeconds).toBe(10);
      expect(p.config.clipCount).toBe(DEFAULT_CLIP_COUNT);
      expect(p.config.mode).toBe('onevone');
      expect(p.config.url).toBe('http://localhost:3107/dev/mode/onevone');
    }
  });
  it('overrides are parsed and bounded; junk is a config error (exit 2), not a silent default', () => {
    const ok = buildPlan({ ...on, FEL_NIGHTLY_CLIPS_SEED: '42', FEL_NIGHTLY_CLIPS_CLIP_SECONDS: '5', FEL_NIGHTLY_CLIPS_CLIP_COUNT: '2' });
    expect(ok.run && ok.config.seed === 42 && ok.config.clipSeconds === 5 && ok.config.clipCount === 2).toBe(true);
    for (const [k, v] of [
      ['FEL_NIGHTLY_CLIPS_SEED', 'abc'], ['FEL_NIGHTLY_CLIPS_SEED', '0'], ['FEL_NIGHTLY_CLIPS_SEED', '99999999999'], ['FEL_NIGHTLY_CLIPS_SEED', '-3'],
      ['FEL_NIGHTLY_CLIPS_CLIP_SECONDS', '1'], ['FEL_NIGHTLY_CLIPS_CLIP_SECONDS', '31'], ['FEL_NIGHTLY_CLIPS_CLIP_SECONDS', '10.5'],
      ['FEL_NIGHTLY_CLIPS_CLIP_COUNT', '0'], ['FEL_NIGHTLY_CLIPS_CLIP_COUNT', '13'], ['FEL_NIGHTLY_CLIPS_MODE', 'karate'],
    ] as const) {
      const p = buildPlan({ ...on, [k]: v });
      expect(p.run, `${k}=${v}`).toBe(false);
      if (!p.run) expect(p.exit).toBe(EXIT.badConfig);
    }
    expect(parseSeed(undefined)).toBe(DEFAULT_SEED);
    expect(parseSeed('4294967295')).toBe(4294967295);
  });
  it('only a localhost dev server on an explicit port that is not :3000 (AM\'s /try) is accepted', () => {
    expect(checkBaseUrl('http://localhost:3107').ok).toBe(true);
    expect(checkBaseUrl('http://127.0.0.1:4010').ok).toBe(true);
    for (const u of ['http://localhost:3000', 'http://127.0.0.1:3000', 'http://localhost', 'https://localhost:3107', 'http://example.com:3107', 'http://192.168.1.5:3107', 'nope']) {
      expect(checkBaseUrl(u).ok, u).toBe(false);
    }
    const p = buildPlan({ ...on, FEL_NIGHTLY_CLIPS_BASE_URL: 'http://localhost:3000' });
    expect(p.run).toBe(false);
  });
  it('clip names are stable, zero-padded and carry mode, seed, run time, index and length', () => {
    expect(clipFileName('onevone', 20261204, '030000', 0, 10)).toBe('onevone-seed20261204-030000-clip01-10s.webm');
    expect(clipFileName('onevone', 7, '235959', 11, 10)).toBe('onevone-seed7-235959-clip12-10s.webm');
    expect(localDate(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});

describe('the seeded Math.random the browser gets', () => {
  const draws = (src: string, n: number): number[] => {
    const sandbox = { Math: Object.create(Math) as Math, window: {} as Record<string, unknown> };
    new Function('Math', 'window', src)(sandbox.Math, sandbox.window);
    expect(sandbox.window.__FEL_NIGHTLY_SEED__).toBeTypeOf('number');
    return Array.from({ length: n }, () => sandbox.Math.random());
  };
  it('is the same stream every time for one seed, and a different one for another', () => {
    const a = draws(seededRandomInitScript(1337), 8);
    expect(draws(seededRandomInitScript(1337), 8)).toEqual(a);
    expect(draws(seededRandomInitScript(1338), 8)).not.toEqual(a);
    for (const x of a) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThan(1); }
  });
  it('matches the exported mulberry32 (so the manifest/seed means one thing)', () => {
    const r = mulberry32(20261204);
    expect(draws(seededRandomInitScript(20261204), 5)).toEqual([r(), r(), r(), r(), r()]);
  });
});

describe('the dated folder is created only after the server answers', () => {
  const cfg = (() => {
    const p = buildPlan(on, new Date(2026, 11, 4, 3, 0, 0));
    if (!p.run) throw new Error('expected a runnable plan');
    return p.config;
  })();
  const io = (over: Partial<{ chromeExists: () => boolean; serverAnswers: () => Promise<boolean>; mkdir: (d: string) => void; realpath: (p: string) => string }>) => {
    const log: string[] = [];
    return {
      log,
      io: {
        chromeExists: (path: string) => { log.push(`chrome:${path}`); return over.chromeExists ? over.chromeExists() : true; },
        serverAnswers: async (port: number) => { log.push(`server:${port}`); return over.serverAnswers ? over.serverAnswers() : true; },
        mkdir: (dir: string) => { log.push(`mkdir:${dir}`); over.mkdir?.(dir); },
        realpath: (p: string) => over.realpath ? over.realpath(p) : p,
      },
    };
  };

  it('a no-server result exits 4 and never creates the dated output folder', async () => {
    const { log, io: fake } = io({ serverAnswers: async () => false });
    const r = await prepareOutDir(cfg, fake);
    expect(r.ok).toBe(false);
    if (!r.ok) { expect(r.exit).toBe(EXIT.serverDown); expect(r.message).toMatch(/no dev server on localhost:3107/); }
    expect(log.filter((x) => x.startsWith('mkdir:'))).toEqual([]);
    expect(log).toEqual([`chrome:${cfg.chrome}`, 'server:3107']);
  });

  it('missing Chrome also skips the folder (exit 5), even if a server would have answered', async () => {
    const { log, io: fake } = io({ chromeExists: () => false, serverAnswers: async () => true });
    const r = await prepareOutDir(cfg, fake);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.exit).toBe(EXIT.noBrowser);
    expect(log).toEqual([`chrome:${cfg.chrome}`]);   // server is not even asked; mkdir never runs
  });

  it('creates the dated folder only after Chrome is found and the server has answered, in that order', async () => {
    const { log, io: fake } = io({});
    const r = await prepareOutDir(cfg, fake);
    expect(r.ok).toBe(true);
    expect(log).toEqual([`chrome:${cfg.chrome}`, 'server:3107', `mkdir:${cfg.outDir}`]);
  });

  it('the runner itself, with no server, exits without creating a unique output folder', () => {
    // a path that must not exist before or after: pins run.mts wiring, not just the extracted helper
    const unique = `${HDD_ROOT}/FEL/nightly-clips/_must-not-exist-nc1-unit`;
    expect(existsSync(unique)).toBe(false);
    const run = join(__dirname, '..', '..', 'scripts', 'nightly-clips', 'run.mts');
    const env = { ...process.env, [SWITCH_ENV]: '1', FEL_NIGHTLY_CLIPS_OUT_ROOT: unique, FEL_NIGHTLY_CLIPS_BASE_URL: 'http://127.0.0.1:3199' };
    const r = spawnSync(process.execPath, ['--import', 'tsx', run], { env, encoding: 'utf8', timeout: 20_000 });
    // Mini with the drive: exit 4 (no server). CI without the drive, or without Chrome: 3 or 5. Never 0, and never a folder.
    expect([EXIT.serverDown, EXIT.driveMissing, EXIT.noBrowser]).toContain(r.status);
    expect(existsSync(unique)).toBe(false);
  });
});


describe('F1: requests and navigations stay on the allowed origin', () => {
  const base = 'http://localhost:3107';
  it('allows a same-origin stay (localhost or 127.0.0.1, same port) and Playwright\'s about:blank', () => {
    for (const u of [
      'http://localhost:3107', 'http://localhost:3107/', 'http://localhost:3107/dev/mode/onevone',
      'http://localhost:3107/dev/mode/onevone?x=1', 'http://127.0.0.1:3107/dev/mode/onevone',
      'about:blank', 'about:srcdoc',
    ]) expect(isAllowedNavUrl(u, base), u).toBe(true);
  });
  it('refuses a redirect or navigation to :3000 in every spelling', () => {
    for (const u of [
      'http://localhost:3000', 'http://localhost:3000/try', 'http://127.0.0.1:3000/',
      'http://localhost:03000/', 'http://localhost:3000?x=1', 'http://localhost:3000#x',
    ]) expect(isAllowedNavUrl(u, base), u).toBe(false);
  });
  it('refuses https and any off-host URL, including a same port on another host', () => {
    for (const u of [
      'https://localhost:3107/dev/mode/onevone', 'http://example.com:3107/', 'http://192.168.1.5:3107/',
      'http://0.0.0.0:3107/', 'file:///Volumes/500GB%20HDD/FEL/clip.webm', 'ws://localhost:3107/',
      'http://localhost:3108/', 'http://localhost/', 'not a url',
    ]) expect(isAllowedNavUrl(u, base), u).toBe(false);
  });
  it('the runner installs a route + framenavigated lock and re-checks page.url() after goto', () => {
    const src = readFileSync(join(__dirname, '..', '..', 'scripts', 'nightly-clips', 'run.mts'), 'utf8');
    expect(src).toMatch(/installOriginLock/);
    expect(src).toMatch(/context\(\)\.route\(/);
    expect(src).toMatch(/framenavigated/);
    expect(src).toMatch(/isAllowedNavUrl\(page\.url\(\)/);
    expect(src).toMatch(/EXIT\.navLocked/);
    // the probe browser (file:// read-back) must not use this lock — file:// would be aborted
    const probe = src.slice(src.indexOf('probeBrowser'));
    expect(probe).not.toMatch(/installOriginLock/);
  });
});

describe('F2: realpath + device check before every write; mkdir only after the check', () => {
  const ROOT_DEV = 1;
  const HDD_DEV = 2;
  const target = `${HDD_ROOT}/FEL/nightly-clips/2026-12-04/clip.webm`;
  const parent = `${HDD_ROOT}/FEL/nightly-clips/2026-12-04`;
  const io = (over: Partial<{ exists: (p: string) => boolean; statDev: (p: string) => number; realpath: (p: string) => string; mkdir: (d: string) => void; unlink: (p: string) => void; rootDev: number }>) => ({
    rootDev: over.rootDev ?? ROOT_DEV,
    hddRoot: HDD_ROOT,
    exists: over.exists ?? ((p: string) => p === HDD_ROOT || p.startsWith(`${HDD_ROOT}/`)),
    statDev: over.statDev ?? ((p: string) => (p === '/' ? ROOT_DEV : HDD_DEV)),
    realpath: over.realpath ?? ((p: string) => p),
    mkdir: over.mkdir ?? ((_d: string) => {}),
    unlink: over.unlink ?? ((_p: string) => {}),
  });

  it('a same-device folder named like the drive is refused, and mkdir is not called', () => {
    const log: string[] = [];
    const fake = io({
      statDev: (p) => { log.push(`stat:${p}`); return ROOT_DEV; },
      mkdir: (d) => { log.push(`mkdir:${d}`); },
    });
    expect(() => assertVolumeReady(target, fake)).toThrow(/same disk as \//);
    expect(() => mkdirOnHdd(parent, fake)).toThrow(/same disk as \//);
    expect(log.filter((x) => x.startsWith('mkdir:'))).toEqual([]);
  });

  it('a symlink escape under the drive root is refused before any mkdir', () => {
    const log: string[] = [];
    const escaped = `${HDD_ROOT}/FEL/escape`;
    const fake = io({
      exists: (p) => p === HDD_ROOT || p === `${HDD_ROOT}/FEL` || p === escaped,
      realpath: (p) => (p === escaped ? '/Users/elijahbonds/Movies' : p),
      mkdir: (d) => { log.push(`mkdir:${d}`); },
    });
    expect(() => assertVolumeReady(`${escaped}/clip.webm`, fake)).toThrow(/symlink escape/);
    expect(() => mkdirOnHdd(`${escaped}/dir`, fake)).toThrow(/symlink escape/);
    expect(log).toEqual([]);
  });

  it('a write is refused after the device id changes (the drive was replaced by a boot-disk folder)', () => {
    let dev = HDD_DEV;
    const log: string[] = [];
    const fake = io({
      statDev: (p) => (p === '/' ? ROOT_DEV : dev),
      mkdir: (d) => { log.push(`mkdir:${d}`); },
    });
    expect(assertVolumeReady(target, fake)).toBe(target);
    dev = ROOT_DEV;   // mid-run swap
    expect(() => assertVolumeReady(target, fake)).toThrow(/same disk|device changed|stray folder/);
    expect(() => mkdirOnHdd(parent, fake)).toThrow(/same disk|device changed|stray folder/);
    expect(log).toEqual([]);
  });

  it('mkdirOnHdd checks the volume first, then mkdirs, then re-checks the created dir', () => {
    const log: string[] = [];
    const fake = io({
      statDev: (p) => { log.push(`stat:${p}`); return p === '/' ? ROOT_DEV : HDD_DEV; },
      realpath: (p) => { log.push(`realpath:${p}`); return p; },
      mkdir: (d) => { log.push(`mkdir:${d}`); },
    });
    expect(mkdirOnHdd(parent, fake)).toBe(parent);
    const mkdirAt = log.indexOf(`mkdir:${parent}`);
    expect(mkdirAt).toBeGreaterThan(0);
    expect(log.slice(0, mkdirAt).some((x) => x.startsWith('stat:'))).toBe(true);
    expect(log.slice(mkdirAt + 1).some((x) => x.startsWith('realpath:'))).toBe(true);
  });

  it('fdIsOnHdd accepts only an fd whose device is the HDD and not `/`', () => {
    expect(fdIsOnHdd(HDD_DEV, ROOT_DEV, HDD_DEV)).toBe(true);
    expect(fdIsOnHdd(ROOT_DEV, ROOT_DEV, HDD_DEV)).toBe(false);
    expect(fdIsOnHdd(99, ROOT_DEV, HDD_DEV)).toBe(false);
    expect(fdIsOnHdd(HDD_DEV, HDD_DEV, HDD_DEV)).toBe(false);
  });

  it('isOnHddVolume allows the drive root (a parent of the first mkdir) but not a sibling volume', () => {
    expect(isOnHddVolume(HDD_ROOT)).toBe(true);
    expect(isOnHddVolume(`${HDD_ROOT}/FEL`)).toBe(true);
    expect(isOnHddVolume('/Volumes/500GB HDD2/FEL')).toBe(false);
    expect(existingAncestor(target, (p) => p === HDD_ROOT)).toBe(HDD_ROOT);
  });

  it('the runner re-checks the volume before each clip open and uses mkdirOnHdd after the server answers', () => {
    const src = readFileSync(join(__dirname, '..', '..', 'scripts', 'nightly-clips', 'run.mts'), 'utf8');
    expect(src).toMatch(/mkdirOnHdd\(/);
    expect(src).toMatch(/assertVolumeReady\(/);
    expect(src).toMatch(/openClipOnHdd\(/);
    expect(src).toMatch(/fstatSync/);
    expect(src).toMatch(/fdIsOnHdd\(/);
    expect(src).toMatch(/writeFileOnHdd\(/);
  });
});

describe('F3: Chrome children get only PATH, HOME and TMPDIR', () => {
  it('chromeLaunchEnv keep-lists only those three keys and never copies the rest of the env', () => {
    const env = {
      PATH: '/usr/bin', HOME: '/Users/elijahbonds', TMPDIR: '/tmp',
      AWS_SECRET_ACCESS_KEY: 'should-not-appear', GITHUB_TOKEN: 'should-not-appear',
      FEL_NIGHTLY_CLIPS_ENABLED: '1', NODE_OPTIONS: '--inspect',
    };
    expect(chromeLaunchEnv(env)).toEqual({ PATH: '/usr/bin', HOME: '/Users/elijahbonds', TMPDIR: '/tmp' });
    expect(Object.keys(chromeLaunchEnv(env)).sort()).toEqual([...CHROME_ENV_KEYS].sort());
  });
  it('omits a missing or empty key rather than passing a blank value', () => {
    expect(chromeLaunchEnv({ PATH: '/bin', HOME: '', TMPDIR: undefined })).toEqual({ PATH: '/bin' });
  });
  it('both chromium.launch calls in the runner pass env: chromeLaunchEnv(), and none spread process.env', () => {
    const src = readFileSync(join(__dirname, '..', '..', 'scripts', 'nightly-clips', 'run.mts'), 'utf8');
    expect([...src.matchAll(/chromium\.launch\(/g)]).toHaveLength(2);
    expect([...src.matchAll(/env:\s*chromeLaunchEnv\(\)/g)]).toHaveLength(2);
    expect(src).not.toMatch(/env:\s*process\.env/);
    expect(src).not.toMatch(/env:\s*\{\s*\.\.\.process\.env/);
  });
});

describe('F4: SIGINT cleans up only this run\'s half-written clip; no folder before the server answers', () => {
  const ROOT_DEV = 1;
  const HDD_DEV = 2;
  const file = `${HDD_ROOT}/FEL/nightly-clips/2026-12-04/partial.webm`;
  const vol = (unlinked: string[]) => ({
    rootDev: ROOT_DEV, hddRoot: HDD_ROOT,
    exists: (p: string) => p === HDD_ROOT || p.startsWith(`${HDD_ROOT}/`),
    statDev: (p: string) => (p === '/' ? ROOT_DEV : HDD_DEV),
    realpath: (p: string) => p,
    unlink: (p: string) => { unlinked.push(p); },
  });

  it('unlinks a partial clip that is still on the drive, and does nothing for an empty path', () => {
    const gone: string[] = [];
    expect(unlinkPartialClip(file, vol(gone))).toBe(true);
    expect(gone).toEqual([file]);
    const gone2: string[] = [];
    expect(unlinkPartialClip('', vol(gone2))).toBe(false);
    expect(gone2).toEqual([]);
  });

  it('refuses to unlink a path off the drive (does not touch it)', () => {
    const gone: string[] = [];
    expect(() => unlinkPartialClip('/tmp/not-on-the-drive.webm', vol(gone))).toThrow(/refusing to write outside/);
    expect(gone).toEqual([]);
  });

  it('the runner calls cleanupPartial on SIGINT, and cleanupPartial unlinks only `partial`', () => {
    const src = readFileSync(join(__dirname, '..', '..', 'scripts', 'nightly-clips', 'run.mts'), 'utf8');
    expect(src).toMatch(/process\.on\('SIGINT'/);
    expect(src).toMatch(/cleanupPartial\(\)/);
    expect(src).toMatch(/unlinkPartialClip\(partial/);
    const handler = src.slice(src.indexOf("process.on('SIGINT'"));
    expect(handler).toMatch(/cleanupPartial\(\)/);
    expect(handler).toMatch(/process\.exit\(130\)/);
  });
});
