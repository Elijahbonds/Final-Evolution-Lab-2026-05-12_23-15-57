/**
 * HUB CHANGE QUEUE: the file queue. Server-only.
 *
 * P1 uses files, no database table and no migration:
 *   <dir>/<id>.json                   one request per file
 *   <dir>/<id>.png|.jpg|.webp         its one optional screenshot, re-encoded without metadata
 * <dir> is HUB_CHANGE_QUEUE_DIR when set (absolute), otherwise ~/Claude/change-queue/.
 * One exclusive lock serializes every write to the queue.
 */
import 'server-only';
import { AsyncLocalStorage } from 'node:async_hooks';
import { constants, type Stats } from 'node:fs';
import { lstat, mkdir, open, readdir, realpath, rename } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { scrubText, scrubValue } from './scrub';
import type { ChangeRequest, ScreenshotInfo } from './types';

type Env = Record<string, string | undefined>;

export const ID_RE = /^cq-[0-9]{13}-[0-9a-f]{8}$/;
export const MAX_TEXT_CHARS = 4000;
export const MAX_SCREENSHOT_BYTES = 5 * 1024 * 1024;
export const MAX_SCREENSHOT_PIXELS = 25_000_000;
export const MAX_REQUEST_BYTES = 64 * 1024;
export const MAX_STORED_REQUESTS = 200;
export const RETENTION_DAYS = 30;
export const RETENTION_MS = RETENTION_DAYS * 24 * 60 * 60 * 1000;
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

export function isExpired(req: Pick<ChangeRequest, 'createdAt'>, now: number = Date.now()): boolean {
  const created = Date.parse(req.createdAt);
  return !Number.isFinite(created) || now - created >= RETENTION_MS;
}

function ownedByMe(st: Stats): boolean {
  return typeof process.getuid !== 'function' || st.uid === process.getuid();
}

/** A path inside the queue directory for a validated id and a fixed suffix. */
function fileFor(dir: string, id: string, suffix: string): string {
  if (!isSafeId(id)) throw new QueueError('bad request id', 400);
  const p = path.join(dir, id + suffix);
  if (path.dirname(p) !== dir) throw new QueueError('bad request id', 400);
  return p;
}

function codeOf(e: unknown): string | undefined {
  return (e as { code?: string }).code;
}

async function outsideRepositories(dir: string): Promise<void> {
  const candidates = [dir];
  let probe = dir;
  for (;;) {
    try {
      const real = await realpath(probe);
      candidates.push(path.join(real, path.relative(probe, dir)));
      break;
    } catch {
      const parent = path.dirname(probe);
      if (parent === probe) break;
      probe = parent;
    }
  }
  for (const c of candidates) {
    if (c.split(path.sep).some((seg) => seg.toLowerCase() === 'public')) {
      throw new QueueError('queue directory must be outside public folders and repositories', 500);
    }
    for (let cur = c; ; cur = path.dirname(cur)) {
      try {
        await lstat(path.join(cur, '.git'));
        throw new QueueError('queue directory must be outside public folders and repositories', 500);
      } catch (e) {
        if (e instanceof QueueError) throw e;
        if (codeOf(e) !== 'ENOENT' && codeOf(e) !== 'ENOTDIR') throw e;
      }
      if (path.dirname(cur) === cur) break;
    }
  }
}

function checkDir(st: Stats): void {
  if (!st.isDirectory() || st.isSymbolicLink()) throw new QueueError('queue directory is not a safe directory', 500);
  if (!ownedByMe(st) || (st.mode & 0o777) !== 0o700) {
    throw new QueueError('queue directory must be owned by the current user with permissions 0700', 500);
  }
}

async function ensureDir(dir: string): Promise<void> {
  await outsideRepositories(dir);
  try {
    checkDir(await lstat(dir));
  } catch (e) {
    if (codeOf(e) !== 'ENOENT') throw e;
    await mkdir(dir, { recursive: true, mode: 0o700 });
    checkDir(await lstat(dir));
  }
}

function checkFile(st: Stats): void {
  if (!st.isFile() || st.isSymbolicLink() || st.nlink !== 1) throw new QueueError('queue file is not a safe regular file', 500);
  if (!ownedByMe(st) || (st.mode & 0o777) !== 0o600) {
    throw new QueueError('queue files must be owned by the current user with permissions 0600', 500);
  }
}

async function readBounded(file: string, max: number): Promise<Buffer | null> {
  let h;
  try {
    h = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  } catch (e) {
    if (codeOf(e) === 'ENOENT') return null;
    throw new QueueError('queue file could not be read', 500);
  }
  try {
    const st = await h.stat();
    checkFile(st);
    if (st.size > max) throw new QueueError('queue file exceeds the size limit', 500);
    const chunk = Buffer.alloc(64 * 1024);
    const chunks: Buffer[] = [];
    let total = 0;
    for (;;) {
      const { bytesRead } = await h.read(chunk, 0, Math.min(chunk.length, max + 1 - total), total);
      if (bytesRead === 0) break;
      total += bytesRead;
      if (total > max) throw new QueueError('queue file exceeds the size limit', 500);
      chunks.push(Buffer.from(chunk.subarray(0, bytesRead)));
    }
    return Buffer.concat(chunks, total);
  } finally {
    await h.close();
  }
}

async function moveAside(file: string, kind: string): Promise<void> {
  try {
    await rename(file, path.join(path.dirname(file), '.failed-' + kind + '-' + randomBytes(6).toString('hex')));
  } catch {
    // The original failure is what the caller reports.
  }
}

async function writeAtomic(file: string, body: Buffer | string): Promise<void> {
  try {
    checkFile(await lstat(file));
  } catch (e) {
    if (codeOf(e) !== 'ENOENT') throw e;
  }
  const tmp = file + '.' + randomBytes(6).toString('hex') + '.tmp';
  const h = await open(tmp, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
  try {
    try {
      await h.chmod(0o600);
      await h.writeFile(body);
      await h.sync();
    } finally {
      await h.close();
    }
    await rename(tmp, file);
  } catch {
    await moveAside(tmp, 'write');
    throw new QueueError('could not save the queue file', 500);
  }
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

/** Decodes and re-encodes the image, applying orientation and dropping EXIF, GPS, XMP and other metadata. */
async function reencode(body: Buffer, kind: ImageKind): Promise<Buffer> {
  let out: Buffer;
  try {
    const { default: sharp } = await import('sharp');
    const img = sharp(body, { failOn: 'warning', limitInputPixels: MAX_SCREENSHOT_PIXELS, animated: false });
    const meta = await img.metadata();
    const expected = kind.ext === 'jpg' ? 'jpeg' : kind.ext;
    if (meta.format !== expected) throw new Error('format mismatch');
    const oriented = img.rotate();
    out = kind.ext === 'png' ? await oriented.png().toBuffer()
      : kind.ext === 'jpg' ? await oriented.jpeg({ quality: 90 }).toBuffer()
      : await oriented.webp().toBuffer();
  } catch {
    throw new QueueError('the screenshot must be a readable PNG, JPEG or WebP image', 415);
  }
  if (out.length > MAX_SCREENSHOT_BYTES) throw new QueueError('the screenshot is too large (at most 5 MiB)', 413);
  return out;
}

function scrubbed<T>(value: T): T {
  try {
    return scrubValue(value);
  } catch {
    throw new QueueError('could not check the request for secrets', 500);
  }
}

export function cleanText(raw: unknown): string {
  if (typeof raw !== 'string') throw new QueueError('type the change you want');
  let text = raw.replace(/\r\n?/g, '\n').trim();
  if (!text) throw new QueueError('type the change you want');
  if (text.length > MAX_TEXT_CHARS) throw new QueueError('the change is too long (at most ' + MAX_TEXT_CHARS + ' characters)');
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text)) throw new QueueError('the change contains characters that are not allowed');
  try {
    text = scrubText(text);
  } catch {
    throw new QueueError('could not check the request for secrets', 500);
  }
  if (text.length > MAX_TEXT_CHARS) throw new QueueError('the change is too long (at most ' + MAX_TEXT_CHARS + ' characters)');
  return text;
}

interface LockContext { dir: string; active: boolean }
const lockContext = new AsyncLocalStorage<LockContext>();

function alive(pid: unknown): boolean {
  if (typeof pid !== 'number' || !Number.isInteger(pid) || pid <= 0) return true;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return codeOf(e) !== 'ESRCH';
  }
}

/**
 * ONE UPDATE AT A TIME. The exclusive lock covers creating, splitting and keeping requests.
 * A lock left by a process that no longer exists may be recovered after 10 minutes. Release checks the owner token.
 */
export async function acquireSplitLock(env: Env = process.env, now: number = Date.now()): Promise<(() => Promise<void>) | null> {
  const dir = queueDir(env);
  await ensureDir(dir);
  const lock = path.join(dir, '.split.lock');
  const token = randomBytes(16).toString('hex');
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const h = await open(lock, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
      try {
        await h.chmod(0o600);
        await h.writeFile(JSON.stringify({ pid: process.pid, token }));
      } finally {
        await h.close();
      }
      let released = false;
      return async () => {
        if (released) return;
        released = true;
        try {
          const body = await readBounded(lock, 1024);
          if (body && (JSON.parse(body.toString('utf8')) as { token?: string }).token === token) {
            await rename(lock, path.join(dir, '.split.lock.released'));
          }
        } catch {
          // Leave the lock in place rather than remove a lock whose owner cannot be verified.
        }
      };
    } catch (e) {
      if (codeOf(e) !== 'EEXIST') throw e;
      if (attempt > 0) return null;
      const recovery = path.join(dir, '.split.lock.recovery');
      try {
        const r = await open(recovery, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
        try {
          const st = await lstat(lock);
          const body = await readBounded(lock, 1024);
          const owner = body ? JSON.parse(body.toString('utf8')) as { pid?: number } : null;
          if (owner && now - st.mtimeMs > 10 * 60 * 1000 && !alive(owner.pid)) {
            await rename(lock, path.join(dir, '.split.lock.stale'));
            continue;
          }
          return null;
        } finally {
          await r.close();
          await rename(recovery, path.join(dir, '.split.lock.recovery-released'));
        }
      } catch {
        return null;
      }
    }
  }
  return null;
}

/** Runs fn while holding the queue lock. */
export async function withQueueLock<T>(env: Env, fn: () => Promise<T>, now?: number): Promise<T> {
  const dir = queueDir(env);
  const current = lockContext.getStore();
  if (current?.active && current.dir === dir) return fn();
  let release: (() => Promise<void>) | null = null;
  for (let i = 0; i < 6; i += 1) {
    release = await acquireSplitLock(env, now ?? Date.now());
    if (release) break;
    await new Promise((r) => setTimeout(r, 20));
  }
  if (!release) throw new QueueError('another queue update is running; one job at a time', 409);
  const ctx: LockContext = { dir, active: true };
  try {
    return await lockContext.run(ctx, fn);
  } finally {
    ctx.active = false;
    await release();
  }
}

function serialize(req: ChangeRequest): { next: ChangeRequest; body: string } {
  const next = scrubbed(req);
  if (next.split && (!Array.isArray(next.split.jobs) || next.split.jobs.length > 5 ||
      !Array.isArray(next.split.rejected) || next.split.rejected.length > 5)) {
    throw new QueueError('the queue record has too many jobs', 413);
  }
  const body = JSON.stringify(next, null, 2) + '\n';
  if (Buffer.byteLength(body, 'utf8') > MAX_REQUEST_BYTES) throw new QueueError('the queue record is too large', 413);
  return { next, body };
}

export async function createRequest(input: { text: unknown; screenshot?: Buffer | null }, env: Env = process.env, now: number = Date.now()): Promise<ChangeRequest> {
  const text = cleanText(input.text);
  let image: { kind: ImageKind; body: Buffer } | null = null;
  if (input.screenshot && input.screenshot.length > 0) {
    if (input.screenshot.length > MAX_SCREENSHOT_BYTES) throw new QueueError('the screenshot is too large (at most 5 MiB)', 413);
    const kind = sniffImage(input.screenshot);
    if (!kind) throw new QueueError('the screenshot must be a PNG, JPEG or WebP image', 415);
    image = { kind, body: await reencode(input.screenshot, kind) };
  }
  const dir = queueDir(env);
  return withQueueLock(env, async () => {
    const names = await readdir(dir);
    const stored = new Set(names.map((n) => n.split('.')[0]).filter(isSafeId));
    if (stored.size >= MAX_STORED_REQUESTS) {
      throw new QueueError('the change queue is full; the owner must remove old requests before adding more', 409);
    }
    let id = newId(now);
    while (stored.has(id)) id = newId(now);
    const iso = new Date(now).toISOString();
    const screenshot: ScreenshotInfo | null = image
      ? { file: id + '.' + image.kind.ext, type: image.kind.type, bytes: image.body.length }
      : null;
    const req: ChangeRequest = {
      version: 1, id, createdAt: iso, updatedAt: iso, text, screenshot,
      status: 'queued', split: null, splitError: null, keptAt: null,
    };
    const { next, body } = serialize(req);
    const imagePath = image ? fileFor(dir, id, '.' + image.kind.ext) : null;
    if (image && imagePath) await writeAtomic(imagePath, image.body);
    try {
      await writeAtomic(fileFor(dir, id, '.json'), body);
    } catch (e) {
      if (imagePath) await moveAside(imagePath, 'screenshot');
      throw e;
    }
    return next;
  });
}

function parseRequest(body: Buffer, id: string): ChangeRequest | null {
  try {
    const v = JSON.parse(body.toString('utf8')) as ChangeRequest;
    if (!v || v.version !== 1 || v.id !== id || typeof v.text !== 'string') return null;
    const clean = scrubValue(v);
    if (clean.splitError !== null && clean.splitError !== undefined) {
      const allowed = [
        'the model reply did not match the required job format', 'the model reply was not JSON',
        'the local model returned an error', 'the local model reply is too large', 'the local model reply was not valid',
        'the local model reply had no text', 'the local model could not be reached', 'the local model name is not valid',
        'the local model settings are not valid', 'the queue record is too large', 'the dry-run split failed',
      ];
      if (!allowed.includes(clean.splitError)) clean.splitError = 'the dry-run split failed';
    }
    return clean;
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
  return withQueueLock(env, async () => {
    try {
      checkFile(await lstat(fileFor(dir, req.id, '.json')));
    } catch (e) {
      if (codeOf(e) !== 'ENOENT') throw e;
    }
    const existing = await readBounded(fileFor(dir, req.id, '.json'), MAX_REQUEST_BYTES);
    if (!existing) throw new QueueError('request not found', 404);
    const latest = parseRequest(existing, req.id);
    if (!latest) throw new QueueError('queue file could not be read', 500);
    if (isExpired(latest)) throw new QueueError('this request has expired', 410);
    if (latest.status === 'ready_for_push_go') throw new QueueError('this request is already marked ready for push GO', 409);
    const { next, body } = serialize({ ...req, updatedAt: new Date(now).toISOString() });
    await writeAtomic(fileFor(dir, req.id, '.json'), body);
    return next;
  });
}

/** Newest first. Unreadable, expired or foreign files are skipped. Expired files are not deleted automatically. */
export async function listRequests(env: Env = process.env, now: number = Date.now()): Promise<ChangeRequest[]> {
  let ids: string[];
  try {
    const dir = queueDir(env);
    await ensureDir(dir);
    const names = await readdir(dir);
    ids = names.filter((n) => n.endsWith('.json')).map((n) => n.slice(0, -5)).filter(isSafeId).sort().reverse();
  } catch {
    return [];
  }
  const out: ChangeRequest[] = [];
  for (const id of ids) {
    if (out.length >= MAX_LIST) break;
    try {
      const r = await readRequest(id, env);
      if (r && !isExpired(r, now)) out.push(r);
    } catch {
      // skip an unreadable file
    }
  }
  return out;
}

export async function readScreenshot(id: unknown, env: Env = process.env): Promise<{ body: Buffer; type: string } | null> {
  const req = await readRequest(id, env);
  if (!req || !req.screenshot || isExpired(req)) return null;
  const m = /^(cq-[0-9]{13}-[0-9a-f]{8})\.(png|jpg|webp)$/.exec(req.screenshot.file);
  if (!m || m[1] !== req.id) return null;
  const dir = queueDir(env);
  const body = await readBounded(fileFor(dir, req.id, '.' + m[2]), MAX_SCREENSHOT_BYTES);
  if (!body) return null;
  const kind = sniffImage(body);
  if (!kind) return null;
  try {
    const { default: sharp } = await import('sharp');
    const meta = await sharp(body, { failOn: 'warning', limitInputPixels: MAX_SCREENSHOT_PIXELS }).metadata();
    if (meta.exif || meta.xmp || meta.iptc || meta.icc || meta.orientation) {
      return { body: await reencode(body, kind), type: kind.type };
    }
  } catch {
    return null;
  }
  return { body, type: kind.type };
}
