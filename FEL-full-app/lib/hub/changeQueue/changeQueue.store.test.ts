import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequest, isSafeId, listRequests, MAX_SCREENSHOT_BYTES, queueDir, readRequest, readScreenshot, saveRequest, acquireSplitLock } from './store';

let root = '';
let env: Record<string, string | undefined>;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'change-queue-store-'));
  env = { HUB_CHANGE_QUEUE_DIR: join(root, 'queue') };
});
afterEach(() => { vi.unstubAllEnvs(); });

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWNgZGIGAAAOAAeCcsnOAAAAAElFTkSuQmCC', 'base64');
const JPG = Buffer.from('/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAj/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAf/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AJXAIf/Z', 'base64');

describe('queue directory', () => {
  it('defaults to ~/Claude/change-queue', () => {
    const d = queueDir({});
    expect(d.endsWith(join('Claude', 'change-queue'))).toBe(true);
  });
  it('refuses a relative configured directory', () => {
    expect(() => queueDir({ HUB_CHANGE_QUEUE_DIR: '../elsewhere' })).toThrow();
  });
});

describe('queue file read/write safety', () => {
  it('writes one JSON per request plus the image, with safe names derived from the id', async () => {
    const r = await createRequest({ text: 'Make the settings text larger', screenshot: PNG }, env, 1_800_000_000_000);
    expect(isSafeId(r.id)).toBe(true);
    expect(readdirSync(env.HUB_CHANGE_QUEUE_DIR!).filter((n) => n !== '.split.lock.released').sort()).toEqual([r.id + '.json', r.id + '.png']);
    const back = await readRequest(r.id, env);
    expect(back?.text).toBe('Make the settings text larger');
    expect(back?.status).toBe('queued');
    const img = await readScreenshot(r.id, env);
    expect(img?.type).toBe('image/png');
    expect((await listRequests(env)).map((x) => x.id)).toEqual([r.id]);
  });

  it('accepts JPEG and refuses other content whatever it is called', async () => {
    const r = await createRequest({ text: 'a', screenshot: JPG }, env);
    expect(r.screenshot?.file).toBe(r.id + '.jpg');
    await expect(createRequest({ text: 'b', screenshot: Buffer.from('GIF89a....') }, env)).rejects.toThrow(/PNG, JPEG or WebP/);
    await expect(createRequest({ text: 'c', screenshot: Buffer.from('#!/bin/sh\necho hi') }, env)).rejects.toThrow(/PNG, JPEG or WebP/);
  });

  it('refuses a screenshot over the size cap', async () => {
    const big = Buffer.concat([PNG, Buffer.alloc(MAX_SCREENSHOT_BYTES)]);
    await expect(createRequest({ text: 'big', screenshot: big }, env)).rejects.toMatchObject({ status: 413 });
  });

  it('refuses empty or over-long text', async () => {
    await expect(createRequest({ text: '   ' }, env)).rejects.toThrow();
    await expect(createRequest({ text: 'x'.repeat(4001) }, env)).rejects.toThrow(/too long/);
  });

  it('never reads outside the queue through an id (path traversal)', async () => {
    await createRequest({ text: 'a' }, env);
    writeFileSync(join(root, 'secret.json'), JSON.stringify({ version: 1, id: '../secret', text: 'secret' }));
    for (const bad of ['../secret', '..%2fsecret', '/etc/passwd', 'cq-1-2/../../../secret', 'cq-1800000000000-0000000g', '', 'cq-1800000000000-00000000.json', null, 42]) {
      expect(isSafeId(bad)).toBe(false);
      expect(await readRequest(bad, env)).toBeNull();
      expect(await readScreenshot(bad, env)).toBeNull();
    }
    await expect(saveRequest({ ...(await listRequests(env))[0], id: '../secret' }, env)).rejects.toThrow(/bad request id/);
    expect(JSON.parse(readFileSync(join(root, 'secret.json'), 'utf8')).text).toBe('secret');
  });

  it('refuses a queue directory that is a symbolic link', async () => {
    const real = join(root, 'real');
    mkdirSync(real);
    symlinkSync(real, env.HUB_CHANGE_QUEUE_DIR!);
    await expect(createRequest({ text: 'a' }, env)).rejects.toThrow(/safe directory/);
    expect(readdirSync(real)).toEqual([]);
  });

  it('does not follow a symbolic link in place of a request file', async () => {
    const r = await createRequest({ text: 'a' }, env);
    const outside = join(root, 'outside.json');
    writeFileSync(outside, JSON.stringify({ version: 1, id: r.id, text: 'outside' }));
    const { unlinkSync } = await import('node:fs');
    unlinkSync(join(env.HUB_CHANGE_QUEUE_DIR!, r.id + '.json'));
    symlinkSync(outside, join(env.HUB_CHANGE_QUEUE_DIR!, r.id + '.json'));
    await expect(readRequest(r.id, env)).rejects.toThrow();
    await expect(saveRequest(r, env)).rejects.toThrow(/safe regular file/);
    expect(JSON.parse(readFileSync(outside, 'utf8')).text).toBe('outside');
  });

  it('ignores foreign files when listing', async () => {
    const r = await createRequest({ text: 'a' }, env);
    writeFileSync(join(env.HUB_CHANGE_QUEUE_DIR!, 'notes.json'), '{}');
    writeFileSync(join(env.HUB_CHANGE_QUEUE_DIR!, '..json'), '{}');
    expect((await listRequests(env)).map((x) => x.id)).toEqual([r.id]);
  });

  it('allows one split at a time', async () => {
    const a = await acquireSplitLock(env);
    expect(a).not.toBeNull();
    expect(await acquireSplitLock(env)).toBeNull();
    await a!();
    const b = await acquireSplitLock(env);
    expect(b).not.toBeNull();
    await b!();
    expect(existsSync(env.HUB_CHANGE_QUEUE_DIR!)).toBe(true);
  });
});
