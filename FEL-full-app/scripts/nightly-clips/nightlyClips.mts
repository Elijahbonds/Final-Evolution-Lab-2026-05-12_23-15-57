// NIGHTLY-CLIPS-1 — the pure parts (no browser, no network, no writes).
//
// What this lane does: a local Playwright script (run.mts) plays ONE FEL mode on localhost with a fixed seed and saves
// 10 s clips to the 500 GB external drive. Nothing is uploaded or posted, nothing is scheduled, and nothing is ever
// written to the internal disk: if the drive is not mounted the run exits non-zero and does NOT fall back.
//
// Everything that can be decided without a browser is decided here so tests/nightly-clips/nightlyClips.test.ts can pin
// it: the switch, the HDD path guard, the seed/clip config, the localhost URL guard, the file names, and the
// seeded-Math.random init script the browser gets.
import { resolve, sep } from 'node:path';

/** the one switch (off unless set to 1/true/on/yes) — an env twin only; no feel-panel knob, so knobs.ts is untouched */
export const SWITCH_ENV = 'FEL_NIGHTLY_CLIPS_ENABLED';
/** the drive: clips go under here and nowhere else */
export const HDD_ROOT = '/Volumes/500GB HDD';
export const DEFAULT_OUT_ROOT = `${HDD_ROOT}/FEL/nightly-clips`;
export const DEFAULT_SEED = 20261204;
export const DEFAULT_CLIP_SECONDS = 10;
export const DEFAULT_CLIP_COUNT = 3;
export const MIN_CLIP_SECONDS = 2;
export const MAX_CLIP_SECONDS = 30;
export const MAX_CLIP_COUNT = 12;
export const DEFAULT_BASE_URL = 'http://localhost:3107';
/** AM's /try owns :3000 (and its tunnel) — this script must never drive or load it */
export const FORBIDDEN_PORTS: readonly number[] = [3000];
export const DEFAULT_CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
export const DEFAULT_MODE = 'onevone';

/** the modes this script knows how to drive. One is played per run. */
export const MODES: Record<string, { path: string; note: string }> = {
  onevone: { path: '/dev/mode/onevone', note: 'basketball 1v1 on the dev runner; Math.random seeded by the init script, scripted keyboard drive' },
};

/** process exit codes — every non-zero one prints a one-line reason on stderr */
export const EXIT = { ok: 0, disabled: 0, badConfig: 2, driveMissing: 3, serverDown: 4, noBrowser: 5, recordFailed: 6, navLocked: 7 } as const;

export type Plan =
  | { run: false; exit: number; message: string }
  | { run: true; config: ClipConfig };

export interface ClipConfig {
  mode: string;
  seed: number;
  clipSeconds: number;
  clipCount: number;
  baseUrl: string;
  url: string;
  outRoot: string;
  outDir: string;
  date: string;
  chrome: string;
}

export function isOn(v: string | undefined): boolean {
  return /^(1|true|on|yes)$/i.test((v ?? '').trim());
}

const p2 = (n: number) => String(n).padStart(2, '0');
/** local calendar date, YYYY-MM-DD (the Mini runs in America/Los_Angeles) */
export function localDate(d: Date): string {
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
}
export function localTime(d: Date): string {
  return `${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`;
}

/**
 * The path guard. A clip directory is accepted only if, after normalising `..` and relative segments, it is STRICTLY
 * inside the drive root. The drive root itself, a sibling such as "/Volumes/500GB HDD2", relative paths and the
 * internal disk are all refused. (A symlink escape, or a folder named like the drive sitting on the internal disk,
 * is checked by the runner with realpath and a device compare — see isSeparateVolume.)
 */
export function isUnderHdd(p: string, hddRoot: string = HDD_ROOT): boolean {
  if (typeof p !== 'string' || p.trim() === '' || p.includes('\0')) return false;
  if (!p.startsWith('/')) return false;   // a relative path would resolve against the cwd, which is the internal disk
  const root = resolve(hddRoot);
  const abs = resolve(p);
  return abs.startsWith(root + sep) && abs.length > root.length + 1;
}

export function assertUnderHdd(p: string, hddRoot: string = HDD_ROOT): string {
  if (!isUnderHdd(p, hddRoot)) throw new Error(`refusing to write outside ${hddRoot}/: ${JSON.stringify(p)}`);
  return resolve(p);
}

/** a stray folder named like the drive on the internal disk shares the root's device id; a real mount does not */
export function isSeparateVolume(rootDev: number, hddDev: number): boolean {
  return Number.isFinite(rootDev) && Number.isFinite(hddDev) && rootDev !== hddDev;
}

export function parseSeed(v: string | undefined): number | null {
  if (v === undefined || v.trim() === '') return DEFAULT_SEED;
  if (!/^\d{1,10}$/.test(v.trim())) return null;
  const n = Number(v.trim());
  return n >= 1 && n <= 0xffffffff ? n : null;
}

function parseIntIn(v: string | undefined, dflt: number, lo: number, hi: number): number | null {
  if (v === undefined || v.trim() === '') return dflt;
  if (!/^\d{1,4}$/.test(v.trim())) return null;
  const n = Number(v.trim());
  return n >= lo && n <= hi ? n : null;
}

/** localhost only, an explicit non-forbidden port, plain http — so nothing but this machine's own dev server is ever loaded */
export function checkBaseUrl(raw: string): { ok: true; url: URL; port: number } | { ok: false; why: string } {
  let u: URL;
  try { u = new URL(raw); } catch { return { ok: false, why: `not a URL: ${JSON.stringify(raw)}` }; }
  if (u.protocol !== 'http:') return { ok: false, why: `only http://localhost is allowed, got ${u.protocol}` };
  if (u.hostname !== 'localhost' && u.hostname !== '127.0.0.1') return { ok: false, why: `only localhost / 127.0.0.1 is allowed, got ${u.hostname}` };
  if (u.port === '') return { ok: false, why: 'give the dev server port explicitly (e.g. http://localhost:3107)' };
  const port = Number(u.port);
  if (FORBIDDEN_PORTS.includes(port)) return { ok: false, why: `port ${port} belongs to AM's /try — use another port` };
  return { ok: true, url: u, port };
}

/**
 * F1 — a request or navigation may continue only if it stays on http://localhost or http://127.0.0.1
 * at the same port as BASE_URL. :3000, any other host, and any other scheme are refused. about:blank
 * (and about:srcdoc) are allowed so Playwright can open a page before the first goto.
 */
export function isAllowedNavUrl(raw: string, baseUrl: string): boolean {
  if (raw === 'about:blank' || raw === 'about:srcdoc') return true;
  const base = checkBaseUrl(baseUrl);
  if (!base.ok) return false;
  let u: URL;
  try { u = new URL(raw); } catch { return false; }
  if (u.protocol !== 'http:') return false;
  if (u.hostname !== 'localhost' && u.hostname !== '127.0.0.1') return false;
  const port = u.port === '' ? 80 : Number(u.port);
  if (FORBIDDEN_PORTS.includes(port)) return false;
  return port === base.port;
}

/**
 * Decide what a run does from the environment alone. The switch is checked FIRST, so a disabled run never touches the
 * drive, the network or the browser. Env: FEL_NIGHTLY_CLIPS_ENABLED (the switch), _MODE, _SEED, _CLIP_SECONDS,
 * _CLIP_COUNT, _BASE_URL, _OUT_ROOT (must still be under the drive), _CHROME.
 */
export function buildPlan(env: Record<string, string | undefined>, now: Date = new Date()): Plan {
  if (!isOn(env[SWITCH_ENV])) {
    return { run: false, exit: EXIT.disabled, message: `nightly clips are OFF (set ${SWITCH_ENV}=1 to run). Nothing was launched or written.` };
  }
  const bad = (message: string): Plan => ({ run: false, exit: EXIT.badConfig, message });
  const mode = (env.FEL_NIGHTLY_CLIPS_MODE ?? DEFAULT_MODE).trim();
  if (!Object.prototype.hasOwnProperty.call(MODES, mode)) return bad(`unknown mode ${JSON.stringify(mode)} (known: ${Object.keys(MODES).join(', ')})`);
  const seed = parseSeed(env.FEL_NIGHTLY_CLIPS_SEED);
  if (seed === null) return bad('FEL_NIGHTLY_CLIPS_SEED must be an integer 1..4294967295');
  const clipSeconds = parseIntIn(env.FEL_NIGHTLY_CLIPS_CLIP_SECONDS, DEFAULT_CLIP_SECONDS, MIN_CLIP_SECONDS, MAX_CLIP_SECONDS);
  if (clipSeconds === null) return bad(`FEL_NIGHTLY_CLIPS_CLIP_SECONDS must be ${MIN_CLIP_SECONDS}..${MAX_CLIP_SECONDS}`);
  const clipCount = parseIntIn(env.FEL_NIGHTLY_CLIPS_CLIP_COUNT, DEFAULT_CLIP_COUNT, 1, MAX_CLIP_COUNT);
  if (clipCount === null) return bad(`FEL_NIGHTLY_CLIPS_CLIP_COUNT must be 1..${MAX_CLIP_COUNT}`);
  const baseUrl = (env.FEL_NIGHTLY_CLIPS_BASE_URL ?? DEFAULT_BASE_URL).trim();
  const b = checkBaseUrl(baseUrl);
  if (!b.ok) return bad(`FEL_NIGHTLY_CLIPS_BASE_URL: ${b.why}`);
  const outRoot = (env.FEL_NIGHTLY_CLIPS_OUT_ROOT ?? DEFAULT_OUT_ROOT).trim();
  if (!isUnderHdd(outRoot)) return bad(`FEL_NIGHTLY_CLIPS_OUT_ROOT must be under ${HDD_ROOT}/ (clips are never written to the internal disk), got ${JSON.stringify(outRoot)}`);
  const date = localDate(now);
  const outDir = assertUnderHdd(`${resolve(outRoot)}/${date}`);
  return {
    run: true,
    config: {
      mode, seed, clipSeconds, clipCount, baseUrl: b.url.origin, url: `${b.url.origin}${MODES[mode].path}`,
      outRoot: resolve(outRoot), outDir, date, chrome: (env.FEL_NIGHTLY_CLIPS_CHROME ?? DEFAULT_CHROME).trim(),
    },
  };
}

/** one clip's file name — time-stamped so a second run on the same day never overwrites the first */
export function clipFileName(mode: string, seed: number, runTime: string, index: number, seconds: number): string {
  return `${mode}-seed${seed}-${runTime}-clip${String(index + 1).padStart(2, '0')}-${seconds}s.webm`;
}

/** mulberry32 — the generator the browser init script below carries; exported so a test can pin the stream */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The init script the browser runs before any page script: Math.random becomes a seeded stream, so the mode's random
 * choices are the same every night. The modes have no seed hook of their own (OneVOneMode calls Math.random
 * directly) and the brief forbids a gameplay edit, so the seed lives in the harness. It does NOT freeze time: frame
 * timing and input timing still vary, so a clip is "same seed", not "bit-identical".
 */
export function seededRandomInitScript(seed: number): string {
  return `(() => {
  let a = ${seed >>> 0};
  Math.random = function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  window.__FEL_NIGHTLY_SEED__ = ${seed >>> 0};
})();`;
}

/** injected I/O for prepareOutDir — the runner supplies the real fs/net, tests supply fakes */
export interface PrepareIo {
  chromeExists: (path: string) => boolean;
  serverAnswers: (port: number) => Promise<boolean>;
  mkdir: (dir: string) => void;
  realpath: (p: string) => string;
}

/**
 * Chrome, then a live dev server, THEN the dated output folder. A no-server (or no-Chrome) result must not create
 * that folder — there is no "leave an empty date dir behind and clean it up later".
 */
export async function prepareOutDir(cfg: ClipConfig, io: PrepareIo): Promise<{ ok: true } | { ok: false; exit: number; message: string }> {
  if (!io.chromeExists(cfg.chrome)) {
    return { ok: false, exit: EXIT.noBrowser, message: `Chrome not found at ${cfg.chrome} (set FEL_NIGHTLY_CLIPS_CHROME). This script never downloads a browser.` };
  }
  const port = Number(new URL(cfg.baseUrl).port);
  if (!(await io.serverAnswers(port))) {
    return { ok: false, exit: EXIT.serverDown, message: `no dev server on localhost:${port}. Start one with: npx next dev -p ${port}` };
  }
  io.mkdir(cfg.outDir);
  assertUnderHdd(io.realpath(cfg.outDir), io.realpath(HDD_ROOT));
  return { ok: true };
}

/** a realpath may be the drive root itself (the parent of the first mkdir) or strictly inside it */
export function isOnHddVolume(p: string, hddRoot: string = HDD_ROOT): boolean {
  if (typeof p !== 'string' || p.trim() === '' || p.includes('\0') || !p.startsWith('/')) return false;
  const root = resolve(hddRoot);
  const abs = resolve(p);
  return abs === root || (abs.startsWith(root + sep) && abs.length > root.length);
}

/** deepest already-existing ancestor of p (or p itself); lets us realpath a parent BEFORE mkdir */
export function existingAncestor(p: string, exists: (x: string) => boolean): string | null {
  let cur = resolve(p);
  for (;;) {
    if (exists(cur)) return cur;
    const parent = resolve(cur, '..');
    if (parent === cur) return null;
    cur = parent;
  }
}

/** injected I/O for the mid-run volume check (F2) — the runner supplies real fs, tests supply fakes */
export interface VolumeIo {
  rootDev: number;
  hddRoot: string;
  exists: (p: string) => boolean;
  statDev: (p: string) => number;
  realpath: (p: string) => string;
  mkdir?: (dir: string) => void;
  unlink?: (p: string) => void;
}

/**
 * F2 — before any mkdir, open or write: the planned path is under the drive, the drive is still a
 * different device from `/`, and the realpath of the deepest existing ancestor is still on that
 * volume (a symlink swap or a folder named like the drive on the boot disk is refused). Creates nothing.
 */
export function assertVolumeReady(target: string, io: VolumeIo): string {
  const abs = assertUnderHdd(target, io.hddRoot);
  let hddDev: number;
  try { hddDev = io.statDev(io.hddRoot); } catch {
    throw new Error(`the 500 GB drive is not mounted (${io.hddRoot} does not exist). Clips are never written to the internal disk.`);
  }
  if (!isSeparateVolume(io.rootDev, hddDev)) {
    throw new Error(`${io.hddRoot} is on the same disk as / (a stray folder, not the drive); refusing to write.`);
  }
  const realHdd = io.realpath(io.hddRoot);
  if (!isSeparateVolume(io.rootDev, io.statDev(realHdd))) {
    throw new Error(`${io.hddRoot} realpath is not a separate volume; refusing to write.`);
  }
  const ancestor = existingAncestor(abs, io.exists);
  if (!ancestor) throw new Error(`no existing ancestor of ${abs}; refusing to write`);
  const realAncestor = io.realpath(ancestor);
  if (!isOnHddVolume(realAncestor, realHdd)) {
    throw new Error(`symlink escape: ${ancestor} resolves off the drive to ${realAncestor}`);
  }
  if (!isSeparateVolume(io.rootDev, io.statDev(realAncestor))) {
    throw new Error('write would land on the same disk as / (device changed mid-run); refusing');
  }
  return abs;
}

/** an open file is on the drive only if its fd device still matches the HDD and differs from `/` */
export function fdIsOnHdd(fdDev: number, rootDev: number, hddDev: number): boolean {
  return isSeparateVolume(rootDev, fdDev) && fdDev === hddDev;
}

/**
 * mkdir only AFTER the device/realpath check on the existing parent. After mkdir, the created
 * dir's realpath and device are checked again; a dir that landed off the drive is refused (this
 * function does not delete it — only Elijah can name a delete).
 */
export function mkdirOnHdd(dir: string, io: VolumeIo & { mkdir: (d: string) => void }): string {
  const abs = assertVolumeReady(dir, io);
  io.mkdir(abs);
  const real = io.realpath(abs);
  const realHdd = io.realpath(io.hddRoot);
  if (!isUnderHdd(real, realHdd)) {
    throw new Error(`mkdir landed off the drive: ${real}`);
  }
  if (!isSeparateVolume(io.rootDev, io.statDev(real))) {
    throw new Error('mkdir landed on the same disk as /; refusing');
  }
  return abs;
}

/**
 * F4 — unlink only the half-written clip this run created, and only if it still passes the volume
 * check. A path off the drive, or an empty string, is not unlinked.
 */
export function unlinkPartialClip(partial: string, io: VolumeIo & { unlink: (p: string) => void }): boolean {
  if (!partial) return false;
  const abs = assertVolumeReady(partial, io);
  io.unlink(abs);
  return true;
}

/** F3 — the only env the Chrome children get; never a copy of process.env */
export const CHROME_ENV_KEYS = ['PATH', 'HOME', 'TMPDIR'] as const;
export function chromeLaunchEnv(env: NodeJS.Dict<string> = process.env): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of CHROME_ENV_KEYS) {
    const v = env[k];
    if (typeof v === 'string' && v !== '') out[k] = v;
  }
  return out;
}
