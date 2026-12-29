/**
 * WHERE THE HUB READS THE LATEST MINI SNAPSHOT. Server-only.
 *
 * v1 design (docs/HUB-MINI-CONTROL.md, "Data path"): the hub reads files from a directory on the same machine,
 * named by HUB_MINI_CONTROL_SNAPSHOT_DIR. The Mini-side collector writes snapshot.json and screen.jpg there.
 * Nothing is uploaded, and there is no route that accepts a snapshot.
 *
 * The only write here is viewer-heartbeat: after the owner check, only a same-origin client poll of the snapshot route records that the
 * owner has the page open. The collector captures the screen only while that file is fresh.
 *
 *   HUB_MINI_CONTROL_SNAPSHOT_DIR   absolute directory holding snapshot.json and screen.jpg
 *   HUB_MINI_CONTROL_SAMPLE         local preview only: 'normal' or 'below-floor' serves made-up sample data
 *                                   instead of files. Honoured only when NODE_ENV is not 'production'.
 *
 * Reads are capped (snapshot 64 KiB, screen 4 MiB) and the screen file name is fixed, so no request can choose a path.
 */
import 'server-only';
import { constants } from 'node:fs';
import { lstat, open } from 'node:fs/promises';
import path from 'node:path';
import { requireMiniControlOwner } from './access';
import { diskState, parseSnapshot, snapshotAgeSeconds, STALE_AFTER_SECONDS, swapPrecheck } from './schema';
import { sampleSnapshot, type SampleKind } from './samples';
import type { MiniControlResponse, MiniControlSnapshot } from './types';

export const SNAPSHOT_FILE = 'snapshot.json';
export const SCREEN_FILE = 'screen.jpg';
export const HEARTBEAT_FILE = 'viewer-heartbeat';
export const SCREEN_MAX_AGE_SECONDS = 60;
export const HEARTBEAT_MAX_AGE_SECONDS = 15;
const MAX_SNAPSHOT_BYTES = 64 * 1024;
const MAX_SCREEN_BYTES = 4 * 1024 * 1024;
const CLOCK_SKEW_MS = 5000;

type Env = Record<string, string | undefined>;

/** Separate server switch for serving screen images. Default off; only the exact value '1' turns it on. */
export function screenServingEnabled(env: Env = process.env): boolean {
  try {
    return env.MINI_CONTROL_SCREEN_SERVE === '1';
  } catch {
    return false;
  }
}

export function sampleKind(env: Env = process.env): SampleKind | null {
  try {
    if (env.NODE_ENV === 'production') return null;
    const v = env.HUB_MINI_CONTROL_SAMPLE;
    return v === 'normal' || v === 'below-floor' ? v : null;
  } catch {
    return null;
  }
}

function snapshotDir(env: Env): string | null {
  const d = env.HUB_MINI_CONTROL_SNAPSHOT_DIR;
  return typeof d === 'string' && d.length > 0 && path.isAbsolute(d) ? d : null;
}

async function requireRealDir(dir: string): Promise<void> {
  const st = await lstat(dir);
  if (!st.isDirectory() || st.isSymbolicLink()) throw new Error('snapshot directory is not a safe directory');
}

/** Opens without following a symbolic link, checks the open file, and reads at most max + 1 bytes. */
async function readBounded(dir: string, name: string, max: number): Promise<{ body: Buffer; mtimeMs: number }> {
  await requireRealDir(dir);
  const h = await open(path.join(dir, name), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const st = await h.stat();
    if (!st.isFile() || st.size > max) throw new Error('snapshot file is not a regular file within the size limit');
    const chunks: Buffer[] = [];
    const buf = Buffer.alloc(Math.min(max + 1, 64 * 1024));
    let total = 0;
    while (total <= max) {
      const want = Math.min(buf.length, max + 1 - total);
      const { bytesRead } = await h.read(buf, 0, want, total);
      if (bytesRead === 0) break;
      total += bytesRead;
      if (total > max) throw new Error('snapshot file exceeds the size limit');
      chunks.push(Buffer.from(buf.subarray(0, bytesRead)));
    }
    return { body: Buffer.concat(chunks, total), mtimeMs: st.mtimeMs };
  } finally {
    await h.close();
  }
}

function fresh(time: number, now: number, seconds: number): boolean {
  return Number.isFinite(time) && time - now <= CLOCK_SKEW_MS && now - time <= seconds * 1000;
}

/**
 * Records that the owner has Mini Control open. Checks the switch, admin session and pinned owner again before writing.
 * Best effort: if it cannot be written, the collector sees no fresh heartbeat and does not capture.
 */
export async function markViewerPresent(env: Env = process.env, now: number = Date.now()): Promise<void> {
  try {
    if (env.HUB_MINI_CONTROL_ENABLED !== '1') return;
    if (sampleKind(env)) return;
    if (!(await requireMiniControlOwner(env))) return;
    const dir = snapshotDir(env);
    if (!dir) return;
    await requireRealDir(dir);
    const h = await open(
      path.join(dir, HEARTBEAT_FILE),
      constants.O_WRONLY | constants.O_CREAT | constants.O_NOFOLLOW | constants.O_NONBLOCK,
      0o600,
    );
    try {
      const st = await h.stat();
      if (!st.isFile() || st.nlink !== 1) return;
      await h.chmod(0o600);
      const t = new Date(now);
      await h.utimes(t, t);
    } finally {
      await h.close();
    }
  } catch {
    // Monitoring data still loads; screen capture stays off without a heartbeat.
  }
}

async function viewerPresent(dir: string, now: number): Promise<boolean> {
  try {
    const st = await lstat(path.join(dir, HEARTBEAT_FILE));
    return st.isFile() && !st.isSymbolicLink() && st.mtimeMs <= now + CLOCK_SKEW_MS
      && now - st.mtimeMs <= HEARTBEAT_MAX_AGE_SECONDS * 1000;
  } catch {
    return false;
  }
}

type Loaded = { snapshot: MiniControlSnapshot | null; reason: MiniControlResponse['reason']; sample: boolean };

async function loadSnapshot(env: Env, now: number): Promise<Loaded> {
  const kind = sampleKind(env);
  if (kind) return { snapshot: sampleSnapshot(kind, now), reason: 'ok', sample: true };
  const dir = snapshotDir(env);
  if (!dir) return { snapshot: null, reason: 'no_snapshot', sample: false };
  try {
    const { body } = await readBounded(dir, SNAPSHOT_FILE, MAX_SNAPSHOT_BYTES);
    const parsed = parseSnapshot(JSON.parse(body.toString('utf8')));
    return parsed ? { snapshot: parsed, reason: 'ok', sample: false } : { snapshot: null, reason: 'unreadable', sample: false };
  } catch (e) {
    const code = (e as { code?: string }).code;
    return { snapshot: null, reason: code === 'ENOENT' ? 'no_snapshot' : 'unreadable', sample: false };
  }
}

export async function readMiniControl(env: Env = process.env, now: number = Date.now()): Promise<MiniControlResponse> {
  const { snapshot, reason, sample } = await loadSnapshot(env, now);
  const ageSeconds = snapshot ? snapshotAgeSeconds(snapshot.capturedAt, now) : null;
  if (snapshot && !sample && snapshot.screen.available && !screenServingEnabled(env)) {
    snapshot.screen = { available: false, capturedAt: null, width: null, height: null };
  } else if (snapshot && !sample && snapshot.screen.available) {
    const captured = snapshot.screen.capturedAt === null ? NaN : Date.parse(snapshot.screen.capturedAt);
    if (!fresh(captured, now, SCREEN_MAX_AGE_SECONDS)) {
      snapshot.screen = { available: false, capturedAt: null, width: null, height: null };
    }
  }
  return {
    snapshot,
    reason,
    diskState: snapshot ? diskState(snapshot.disk.freeMiB) : null,
    ageSeconds,
    stale: ageSeconds !== null && ageSeconds > STALE_AFTER_SECONDS,
    swapPrecheck: snapshot ? swapPrecheck(snapshot) : null,
    servedAt: new Date(now).toISOString(),
  };
}

export interface ScreenImage { body: Buffer; contentType: 'image/jpeg' | 'image/svg+xml' }

/** The latest screen image, or null. In sample mode a drawn stand-in image marked as sample data. */
export async function readScreenImage(env: Env = process.env, now: number = Date.now()): Promise<ScreenImage | null> {
  const kind = sampleKind(env);
  // Local non-production samples serve only a drawn image. Real frames require the separate server switch.
  if (kind) return { body: Buffer.from(sampleScreenSvg(kind), 'utf8'), contentType: 'image/svg+xml' };
  if (!screenServingEnabled(env)) return null;
  const dir = snapshotDir(env);
  if (!dir) return null;
  // Serve the image only while the owner is viewing and the latest valid snapshot says a fresh capture is available.
  if (!(await viewerPresent(dir, now))) return null;
  const latest = await loadSnapshot(env, now);
  if (!latest.snapshot || !latest.snapshot.screen.available) return null;
  const captured = latest.snapshot.screen.capturedAt === null ? NaN : Date.parse(latest.snapshot.screen.capturedAt);
  if (!fresh(captured, now, SCREEN_MAX_AGE_SECONDS)) return null;
  try {
    const { body, mtimeMs } = await readBounded(dir, SCREEN_FILE, MAX_SCREEN_BYTES);
    if (body.length < 4 || !fresh(mtimeMs, now, SCREEN_MAX_AGE_SECONDS)) return null;
    // JPEG magic bytes only; anything else is refused.
    if (!(body[0] === 0xff && body[1] === 0xd8 && body[2] === 0xff)) return null;
    return { body, contentType: 'image/jpeg' };
  } catch {
    return null;
  }
}

function sampleScreenSvg(kind: SampleKind): string {
  const tint = kind === 'below-floor' ? '#7f1d1d' : '#1e3a8a';
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="800" viewBox="0 0 1280 800">',
    '<rect width="1280" height="800" fill="#0b1020"/>',
    '<rect width="1280" height="48" fill="' + tint + '"/>',
    '<text x="24" y="32" font-family="sans-serif" font-size="22" fill="#ffffff">Sample screen image, not a real Mac Mini screen</text>',
    '<rect x="60" y="110" width="720" height="560" rx="14" fill="#161d33" stroke="#334155"/>',
    '<rect x="90" y="150" width="420" height="22" rx="6" fill="#334155"/>',
    '<rect x="90" y="196" width="640" height="14" rx="6" fill="#263049"/>',
    '<rect x="90" y="226" width="600" height="14" rx="6" fill="#263049"/>',
    '<rect x="90" y="256" width="520" height="14" rx="6" fill="#263049"/>',
    '<rect x="820" y="110" width="400" height="270" rx="14" fill="#161d33" stroke="#334155"/>',
    '<rect x="820" y="400" width="400" height="270" rx="14" fill="#161d33" stroke="#334155"/>',
    '<text x="640" y="740" text-anchor="middle" font-family="sans-serif" font-size="28" fill="#94a3b8">SAMPLE DATA</text>',
    '</svg>',
  ].join('');
}
