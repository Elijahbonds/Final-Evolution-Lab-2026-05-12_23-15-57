/**
 * WHERE THE HUB READS THE LATEST MINI SNAPSHOT. Server-only, read-only.
 *
 * v1 design (docs/HUB-MINI-CONTROL.md, "Data path"): the hub reads files from a directory on the same machine,
 * named by HUB_MINI_CONTROL_SNAPSHOT_DIR. The Mini-side collector writes snapshot.json and screen.jpg there.
 * Nothing is uploaded, and there is no route that accepts a snapshot, so there is no write path to protect.
 *
 *   HUB_MINI_CONTROL_SNAPSHOT_DIR   absolute directory holding snapshot.json and screen.jpg
 *   HUB_MINI_CONTROL_SAMPLE         local preview only: 'normal' or 'below-floor' serves made-up sample data
 *                                   instead of files. Honoured only when NODE_ENV is not 'production'.
 *
 * Reads are capped (snapshot 64 KiB, screen 4 MiB) and the screen file name is fixed, so no request can choose a path.
 */
import 'server-only';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { diskState, parseSnapshot, snapshotAgeSeconds, STALE_AFTER_SECONDS, swapPrecheck } from './schema';
import { sampleSnapshot, type SampleKind } from './samples';
import type { MiniControlResponse, MiniControlSnapshot } from './types';

export const SNAPSHOT_FILE = 'snapshot.json';
export const SCREEN_FILE = 'screen.jpg';
const MAX_SNAPSHOT_BYTES = 64 * 1024;
const MAX_SCREEN_BYTES = 4 * 1024 * 1024;

type Env = Record<string, string | undefined>;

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

type Loaded = { snapshot: MiniControlSnapshot | null; reason: MiniControlResponse['reason']; sample: boolean };

async function loadSnapshot(env: Env, now: number): Promise<Loaded> {
  const kind = sampleKind(env);
  if (kind) return { snapshot: sampleSnapshot(kind, now), reason: 'ok', sample: true };
  const dir = snapshotDir(env);
  if (!dir) return { snapshot: null, reason: 'no_snapshot', sample: false };
  const file = path.join(dir, SNAPSHOT_FILE);
  try {
    const st = await stat(file);
    if (!st.isFile() || st.size > MAX_SNAPSHOT_BYTES) return { snapshot: null, reason: 'unreadable', sample: false };
    const parsed = parseSnapshot(JSON.parse(await readFile(file, 'utf8')));
    return parsed ? { snapshot: parsed, reason: 'ok', sample: false } : { snapshot: null, reason: 'unreadable', sample: false };
  } catch (e) {
    const code = (e as { code?: string }).code;
    return { snapshot: null, reason: code === 'ENOENT' ? 'no_snapshot' : 'unreadable', sample: false };
  }
}

export async function readMiniControl(env: Env = process.env, now: number = Date.now()): Promise<MiniControlResponse> {
  const { snapshot, reason } = await loadSnapshot(env, now);
  const ageSeconds = snapshot ? snapshotAgeSeconds(snapshot.capturedAt, now) : null;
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
export async function readScreenImage(env: Env = process.env): Promise<ScreenImage | null> {
  const kind = sampleKind(env);
  if (kind) return { body: Buffer.from(sampleScreenSvg(kind), 'utf8'), contentType: 'image/svg+xml' };
  const dir = snapshotDir(env);
  if (!dir) return null;
  // Serve the image only while the latest valid snapshot says a screen capture is available.
  const latest = await loadSnapshot(env, Date.now());
  if (!latest.snapshot || !latest.snapshot.screen.available) return null;
  const file = path.join(dir, SCREEN_FILE);
  try {
    const st = await stat(file);
    if (!st.isFile() || st.size > MAX_SCREEN_BYTES || st.size < 4) return null;
    const body = await readFile(file);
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
