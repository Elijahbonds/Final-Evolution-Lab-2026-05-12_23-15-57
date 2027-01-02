/**
 * HUB CHANGE QUEUE: the file queue. Server-only.
 *
 * P1 uses files, no database table and no migration:
 *   <dir>/<id>.json          one request per file
 *   <dir>/<id>.png|.jpg|.webp  its one optional screenshot
 * <dir> is HUB_CHANGE_QUEUE_DIR when set (absolute), otherwise ~/Claude/change-queue/.
 *
 * Safety:
 *   - ids are generated on the server (cq-<time>-<random hex>) and every id from a request must match ID_RE,
 *     so no request can name a path, climb out with "..", or pick a file name;
 *   - the directory must be a real directory, not a symbolic link; files are opened with O_NOFOLLOW and must be
 *     regular files with one link;
 *   - reads are capped; writes go to a fresh temp file (O_EXCL) that is renamed over the target;
 *   - screenshots are accepted only as PNG, JPEG or WebP by their magic bytes, within the size cap.
 */
import 'server-only';
import { constants } from 'node:fs';
import { lstat, mkdir, open, readdir, rename } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import type { ChangeRequest, ScreenshotInfo } from './types';

type Env = Record<string, string | undefined>;

export const ID_RE = /^cq-[0-9]{13}-[0-9a-f]{8}$/;
export const MAX_TEXT_CHARS = 4000;
export const MAX_SCREENSHOT_BYTES = 5 * 1024 * 1024;
export const MAX_REQUEST_BYTES = 64 * 1024;
const MAX_LIST = 200;

export class QueueError extends Error {
  constructor(message: string, readonly status: number = 400) {
    super(message);
  }
}

export function queueDir(env: Env = process.env): string {
  const d = env.HUB_CHANGE_QUEUE_DIR;
  if (typeof d === 'string' && d.trim().length > 0) {
    if (!path.isAbsolute(d.trim())) throw new QueueError('queue directory must be an absolute path', 500);
    return path.resolve(d.trim());
  }
  return path.join(homedir(), 'Claude', 'change-queue');
}

export function isSafeId(id: unknown): id is string {
  return typeof id === 'string' && ID_RE.test(id);
}

export function newId(now: number = Date.now()): string {
  return 'cq-' + String(now).padStart(13, '0') + '-' + randomBytes(4).toString('hex');
}

/** A path inside the queue directory for a validated id and a fixed suffix. */
function fileFor(dir: string, id: string, suffix: string): string {
  if (!isSafeId(id)) throw new QueueError('bad request id', 400);
  const p = path.join(dir, id + suffix);
  if (path.dirname(p) !== dir) throw new QueueError('bad request id', 400);
  return p;
}

async function ensureDir(dir: string): Promise<void> {
  try {
    const st = await lstat(dir);
    if (!st.isDirectory() || st.isSymbolicLink()) throw new QueueError('queue directory is not a safe directory', 500);
  } catch (e) {
    if ((e as { code?: string }).code !== 'ENOENT') throw e;
    await mkdir(dir, { recursive: true, mode: 0o700 });
    const st = await lstat(dir);
    if (!st.isDirectory() || st.isSymbolicLink()) throw new QueueError('queue directory is not a safe directory', 500);
  }
}

async function readBounded(file: string, max: number): Promise<Buffer | null> {
  let h;
  try {
    h = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === 'ENOENT') return null;
    throw new QueueError('queue file could not be read', 500);
  }
  try {
    const st = await h.stat();
    if (!st.isFile() || st.nlink !== 1 || st.size > max) throw new QueueError('queue file is not a regular file within the size limit', 500);
    const buf = Buffer.alloc(max + 1);
    let total = 0;
    while (total <= max) {
      const { bytesRead } = await h.read(buf, total, Math.min(64 * 1024, max + 1 - total), total);
      if (bytesRead === 0) break;
      total += bytesRead;
    }
    if (total > max) throw new QueueError('queue file exceeds the size limit', 500);
    return Buffer.from(buf.subarray(0, total));
  } finally {
    await h.close();
  }
}

async function writeAtomic(file: string, body: Buffer | string): Promise<void> {
  try {
    const st = await lstat(file);
    if (!st.isFile() || st.isSymbolicLink() || st.nlink !== 1) throw new QueueError('queue file is not a safe regular file', 500);
  } catch (e) {
    if ((e as { code?: string }).code !== 'ENOENT') throw e;
  }
  const tmp = file + '.' + randomBytes(6).toString('hex') + '.tmp';
  const h = await open(tmp, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
  try {
    await h.writeFile(body);
    await h.sync();
  } finally {
    await h.close();
  }
  await rename(tmp, file);
}

export type ImageKind = { type: ScreenshotInfo['type']; ext: 'png' | 'jpg' | 'webp' };

/** The image type by magic bytes, or null. The browser's declared type is not trusted. */
export function sniffImage(b: Buffer): ImageKind | null {
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) {
    return { type: 'image/png', ext: 'png' };
  }
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { type: 'image/jpeg', ext: 'jpg' };
  if (b.length >= 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return { type: 'image/webp', ext: 'webp' };
  return null;
}

export function cleanText(raw: unknown): string {
  if (typeof raw !== 'string') throw new QueueError('type the change you want');
  const text = raw.replace(/\r\n?/g, '\n').trim();
  if (!text) throw new QueueError('type the change you want');
  if (text.length > MAX_TEXT_CHARS) throw new QueueError('the change is too long (at most ' + MAX_TEXT_CHARS + ' characters)');
  // Control characters other than newline and tab are refused.
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text)) throw new QueueError('the change contains characters that are not allowed');
  return text;
}

export async function createRequest(input: { text: unknown; screenshot?: Buffer | null }, env: Env = process.env, now: number = Date.now()): Promise<ChangeRequest> {
  const text = cleanText(input.text);
  let image: { kind: ImageKind; body: Buffer } | null = null;
  if (input.screenshot && input.screenshot.length > 0) {
    if (input.screenshot.length > MAX_SCREENSHOT_BYTES) throw new QueueError('the screenshot is too large (at most 5 MiB)', 413);
    const kind = sniffImage(input.screenshot);
    if (!kind) throw new QueueError('the screenshot must be a PNG, JPEG or WebP image', 415);
    image = { kind, body: input.screenshot };
  }
  const dir = queueDir(env);
  await ensureDir(dir);
  const id = newId(now);
  const iso = new Date(now).toISOString();
  let screenshot: ScreenshotInfo | null = null;
  if (image) {
    const file = id + '.' + image.kind.ext;
    await writeAtomic(fileFor(dir, id, '.' + image.kind.ext), image.body);
    screenshot = { file, type: image.kind.type, bytes: image.body.length };
  }
  const req: ChangeRequest = {
    version: 1, id, createdAt: iso, updatedAt: iso, text, screenshot,
    status: 'queued', split: null, splitError: null, keptAt: null,
  };
  await writeAtomic(fileFor(dir, id, '.json'), JSON.stringify(req, null, 2) + '\n');
  return req;
}

function parseRequest(body: Buffer, id: string): ChangeRequest | null {
  try {
    const v = JSON.parse(body.toString('utf8')) as ChangeRequest;
    if (!v || v.version !== 1 || v.id !== id || typeof v.text !== 'string') return null;
    return v;
  } catch {
    return null;
  }
}

export async function readRequest(id: unknown, env: Env = process.env): Promise<ChangeRequest | null> {
  if (!isSafeId(id)) return null;
  const dir = queueDir(env);
  try {
    await ensureDir(dir);
    const body = await readBounded(fileFor(dir, id, '.json'), MAX_REQUEST_BYTES);
    return body ? parseRequest(body, id) : null;
  } catch (e) {
    if (e instanceof QueueError && e.status === 400) return null;
    throw e;
  }
}

export async function saveRequest(req: ChangeRequest, env: Env = process.env, now: number = Date.now()): Promise<ChangeRequest> {
  if (!isSafeId(req.id)) throw new QueueError('bad request id', 400);
  const dir = queueDir(env);
  await ensureDir(dir);
  const next = { ...req, updatedAt: new Date(now).toISOString() };
  await writeAtomic(fileFor(dir, req.id, '.json'), JSON.stringify(next, null, 2) + '\n');
  return next;
}

/** Newest first. Unreadable or foreign files are skipped. */
export async function listRequests(env: Env = process.env): Promise<ChangeRequest[]> {
  const dir = queueDir(env);
  let names: string[];
  try {
    await ensureDir(dir);
    names = await readdir(dir);
  } catch {
    return [];
  }
  const ids = names.filter((n) => n.endsWith('.json')).map((n) => n.slice(0, -5)).filter(isSafeId).sort().reverse().slice(0, MAX_LIST);
  const out: ChangeRequest[] = [];
  for (const id of ids) {
    try {
      const r = await readRequest(id, env);
      if (r) out.push(r);
    } catch {
      // skip an unreadable file
    }
  }
  return out;
}

export async function readScreenshot(id: unknown, env: Env = process.env): Promise<{ body: Buffer; type: string } | null> {
  const req = await readRequest(id, env);
  if (!req || !req.screenshot) return null;
  const m = /^(cq-[0-9]{13}-[0-9a-f]{8})\.(png|jpg|webp)$/.exec(req.screenshot.file);
  if (!m || m[1] !== req.id) return null;
  const dir = queueDir(env);
  const body = await readBounded(fileFor(dir, req.id, '.' + m[2]), MAX_SCREENSHOT_BYTES);
  if (!body) return null;
  const kind = sniffImage(body);
  return kind ? { body, type: kind.type } : null;
}

/**
 * ONE JOB AT A TIME. An exclusive lock file in the queue directory. Returns a release function, or null when
 * another split is running. A lock older than 10 minutes is treated as abandoned and moved aside (never deleted).
 */
export async function acquireSplitLock(env: Env = process.env, now: number = Date.now()): Promise<(() => Promise<void>) | null> {
  const dir = queueDir(env);
  await ensureDir(dir);
  const lock = path.join(dir, '.split.lock');
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const h = await open(lock, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
      await h.close();
      return async () => {
        try { await rename(lock, path.join(dir, '.split.lock.released-' + now + '-' + randomBytes(3).toString('hex'))); } catch { /* already gone */ }
      };
    } catch (e) {
      if ((e as { code?: string }).code !== 'EEXIST') throw e;
      try {
        const st = await lstat(lock);
        if (now - st.mtimeMs > 10 * 60 * 1000) {
          await rename(lock, path.join(dir, '.split.lock.stale-' + now));
          continue;
        }
      } catch { /* raced */ }
      return null;
    }
  }
  return null;
}
