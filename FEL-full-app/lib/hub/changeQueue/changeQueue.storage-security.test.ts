import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import {
  createRequest, listRequests, MAX_REQUEST_BYTES, MAX_STORED_REQUESTS, readRequest, readScreenshot,
  RETENTION_MS, saveRequest,
} from './store';
import { dryRunSplit, markReadyForPushGo, proposalHash } from './splitter';

vi.mock('node:net', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:net')>();
  const { EventEmitter } = await import('node:events');
  const connect = ((opts: { host?: string; port?: number }) => {
    expect(opts).toEqual({ host: '127.0.0.1', port: 8082 });
    const socket = new EventEmitter() as InstanceType<typeof EventEmitter> & { destroy: () => void };
    socket.destroy = () => undefined;
    queueMicrotask(() => socket.emit('error', Object.assign(new Error('refused'), { code: 'ECONNREFUSED' })));
    return socket;
  }) as unknown as typeof actual.connect;
  return { ...actual, default: { ...actual, connect }, connect };
});
const PINNED = '/Users/elijahbonds/models/qwen3.5-9b-mlx-4bit-938d891';
function pinnedPreflight(url: string): Response | null {
  if (url !== 'http://127.0.0.1:11440/v1/models') return null;
  return new Response(JSON.stringify({ data: [{ id: PINNED }] }), { status: 200 });
}
function expectPinned(body: { model: string; chat_template_kwargs?: unknown }): void {
  expect(body.model).toBe(PINNED);
  expect(body.chat_template_kwargs).toEqual({ enable_thinking: false });
}

let root = '';
let dir = '';
let env: Record<string, string | undefined>;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'change-queue-security-'));
  dir = join(root, 'queue');
  env = { HUB_CHANGE_QUEUE_DIR: dir };
});
afterEach(() => {});

// Synthetic values assembled at runtime; none is a real credential.
const github = 'gh' + 'p_' + 'A1b2C3d4'.repeat(5);
const cloud = 'AK' + 'IA' + 'ABCDEFGHIJKLMNOP';
const jwt = ['eyJ' + 'hbGciOiJIUzI1NiJ9', 'eyJ' + 'zdWIiOiJ0ZXN0In0', 'signaturevalue'].join('.');
const password = 'synthetic-password-value';
const privateKey = ['-----BEGIN ' + 'PRIVATE KEY-----', 'SYNTHETICKEYMATERIAL', '-----END ' + 'PRIVATE KEY-----'].join('\n');
const secrets = [
  github, cloud, jwt,
  'password=' + password,
  'https://person:' + password + '@example.invalid/path',
  'Bearer ' + 'abcdefghijklmnop1234',
  privateKey,
];
const values = [github, cloud, jwt, password, 'abcdefghijklmnop1234', 'SYNTHETICKEYMATERIAL'];

function model(...answers: string[]) {
  const prompts: string[] = [];
  let i = 0;
  const fetchImpl = async (url: string, init: RequestInit) => {
    const preflight = pinnedPreflight(url);
    if (preflight) return preflight;
    expectPinned(JSON.parse(String(init.body)));
    prompts.push(String(init.body));
    const a = answers[Math.min(i++, answers.length - 1)];
    return new Response(JSON.stringify({ choices: [{ message: { content: a } }] }), { status: 200 });
  };
  return { fetchImpl, prompts };
}
const jobs = (extra: Record<string, unknown> = {}) => JSON.stringify({
  jobs: [{ title: 'Menu', detail: 'Make it larger', scope: ['components/menu/menu.tsx'], ...extra }],
});

describe('secret redaction', () => {
  it('redacts owner text before the first write and before calling a model', async () => {
    const r = await createRequest({ text: 'Fix the menu\n' + secrets.join('\n') }, env);
    const disk = readFileSync(join(dir, r.id + '.json'), 'utf8');
    for (const v of values) expect(disk).not.toContain(v);
    expect(disk).toContain('[REDACTED]');
    const m = model(jobs(), 'One job.');
    await dryRunSplit(r.id, { env, fetchImpl: m.fetchImpl });
    for (const v of values) expect(m.prompts.join('\n')).not.toContain(v);
  });

  it('redacts every model field, including rejected jobs and the summary', async () => {
    const r = await createRequest({ text: 'Fix the menu' }, env);
    const reply = JSON.stringify({ jobs: [
      { title: 'Menu ' + github, detail: 'Use ' + cloud, scope: ['components/menu/menu.tsx'] },
      { title: 'Rejected ' + jwt, detail: '', scope: ['https://person:' + password + '@example.invalid/x'] },
    ] });
    const m = model(reply, 'Summary ' + github);
    const out = await dryRunSplit(r.id, { env, fetchImpl: m.fetchImpl });
    expect(out.status).toBe('split');
    const disk = readFileSync(join(dir, r.id + '.json'), 'utf8');
    for (const v of values) expect(disk).not.toContain(v);
    await markReadyForPushGo(r.id, env, Date.now(), proposalHash(out.split!));
  });

  it('also redacts direct saves', async () => {
    const r = await createRequest({ text: 'x' }, env);
    await saveRequest({ ...r, text: 'password=' + password }, env);
    expect(readFileSync(join(dir, r.id + '.json'), 'utf8')).not.toContain(password);
  });

  it('stores a generic error when the model returns text that is not JSON', async () => {
    const r = await createRequest({ text: 'x' }, env);
    const m = model('private fragment ' + github);
    await expect(dryRunSplit(r.id, { env, fetchImpl: m.fetchImpl })).rejects.toThrow('the model reply was not JSON');
    const disk = readFileSync(join(dir, r.id + '.json'), 'utf8');
    expect(disk).not.toContain('private fragment');
    expect((await readRequest(r.id, env))?.splitError).toBe('the model reply was not JSON');

    const throwing = async (url: string): Promise<Response> => {
      const preflight = pinnedPreflight(url);
      if (preflight) return preflight;
      throw new Error('private network detail ' + password);
    };
    await expect(dryRunSplit(r.id, { env, fetchImpl: throwing })).rejects.toThrow();
    expect(readFileSync(join(dir, r.id + '.json'), 'utf8')).not.toContain('private network detail');
  });
});

async function jpegWithMetadata() {
  return sharp({ create: { width: 4, height: 2, channels: 3, background: { r: 20, g: 40, b: 60 } } })
    .withMetadata({ orientation: 6 })
    .withExif({
      IFD0: { Copyright: 'Synthetic private copyright' },
      IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '34/1 1/1 0/1', GPSLongitudeRef: 'W', GPSLongitude: '118/1 1/1 0/1' },
    })
    .jpeg().toBuffer();
}

describe('private screenshots and permissions', () => {
  it.each(['jpeg', 'png', 'webp'] as const)('re-encodes %s and removes metadata', async (format) => {
    let image: Buffer;
    if (format === 'jpeg') image = await jpegWithMetadata();
    else image = await sharp(await jpegWithMetadata()).withMetadata().toFormat(format).toBuffer();
    const before = await sharp(image).metadata();
    expect(before.exif).toBeDefined();
    const r = await createRequest({ text: 'screenshot', screenshot: image }, env);
    const stored = readFileSync(join(dir, r.screenshot!.file));
    const after = await sharp(stored).metadata();
    expect(after.format).toBe(format);
    expect(after.exif).toBeUndefined();
    expect(after.xmp).toBeUndefined();
    expect(after.iptc).toBeUndefined();
    expect(after.icc).toBeUndefined();
    expect(after.orientation).toBeUndefined();
    expect(stored.includes(Buffer.from('Synthetic private copyright'))).toBe(false);
    if (format === 'jpeg') {
      expect(after.width).toBe(2);
      expect(after.height).toBe(4);
    }
    expect(statSync(dir).mode & 0o777).toBe(0o700);
    expect(statSync(join(dir, r.id + '.json')).mode & 0o777).toBe(0o600);
    expect(statSync(join(dir, r.screenshot!.file)).mode & 0o777).toBe(0o600);
  });

  it('refuses a truncated image', async () => {
    const fake = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
    await expect(createRequest({ text: 'x', screenshot: fake }, env)).rejects.toMatchObject({ status: 415 });
  });

  it('refuses a directory or file that other users can read', async () => {
    mkdirSync(dir, { mode: 0o755 });
    chmodSync(dir, 0o755);
    await expect(createRequest({ text: 'x' }, env)).rejects.toThrow(/0700/);
    expect(readdirSync(dir)).toEqual([]);
    chmodSync(dir, 0o700);
    const r = await createRequest({ text: 'x' }, env);
    chmodSync(join(dir, r.id + '.json'), 0o644);
    await expect(readRequest(r.id, env)).rejects.toThrow(/0600/);
    await expect(saveRequest(r, env)).rejects.toThrow(/0600/);
  });

  it('refuses queue folders inside a repository or a public folder', async () => {
    mkdirSync(join(root, 'repo'));
    writeFileSync(join(root, 'repo', '.git'), 'gitdir: elsewhere');
    await expect(createRequest({ text: 'x' }, { HUB_CHANGE_QUEUE_DIR: join(root, 'repo', 'queue') })).rejects.toThrow(/outside/);
    await expect(createRequest({ text: 'x' }, { HUB_CHANGE_QUEUE_DIR: join(root, 'public', 'queue') })).rejects.toThrow(/outside/);
  });
});

describe('retention and limits', () => {
  it('hides expired requests without deleting them and refuses updates', async () => {
    const old = Date.now() - RETENTION_MS - 1000;
    const r = await createRequest({ text: 'old', screenshot: await jpegWithMetadata() }, env, old);
    expect(await listRequests(env)).toEqual([]);
    expect(await readScreenshot(r.id, env)).toBeNull();
    await expect(dryRunSplit(r.id, { env, fetchImpl: model(jobs(), 'x').fetchImpl })).rejects.toMatchObject({ status: 410 });
    await expect(markReadyForPushGo(r.id, env)).rejects.toMatchObject({ status: 410 });
    await expect(saveRequest(r, env)).rejects.toMatchObject({ status: 410 });
    expect(readdirSync(dir)).toContain(r.id + '.json');
  });

  it('caps the number of stored requests', async () => {
    mkdirSync(dir, { mode: 0o700 });
    for (let i = 0; i < MAX_STORED_REQUESTS; i += 1) {
      writeFileSync(join(dir, 'cq-' + String(i).padStart(13, '0') + '-00000000.json'), '{}', { mode: 0o600 });
    }
    await expect(createRequest({ text: 'one more' }, env)).rejects.toMatchObject({ status: 409 });
  });

  it('refuses an oversized record or too many stored jobs and keeps the previous file', async () => {
    const r = await createRequest({ text: 'x' }, env);
    const before = readFileSync(join(dir, r.id + '.json'), 'utf8');
    await expect(saveRequest({ ...r, text: 'x'.repeat(MAX_REQUEST_BYTES) }, env)).rejects.toMatchObject({ status: 413 });
    const out = await dryRunSplit(r.id, { env, fetchImpl: model(jobs(), 'One job.').fetchImpl });
    const splitBefore = readFileSync(join(dir, r.id + '.json'), 'utf8');
    const rejected = Array.from({ length: 6 }, () => ({ title: 'bad', scope: [], reason: 'bad' }));
    await expect(saveRequest({ ...out, split: { ...out.split!, rejected } }, env)).rejects.toMatchObject({ status: 413 });
    expect(readFileSync(join(dir, r.id + '.json'), 'utf8')).toBe(splitBefore);
    expect(splitBefore).not.toBe(before);
  });
});

describe('one lock for every update', () => {
  it('prevents create, save and Keep from changing the queue during a split', async () => {
    const r = await createRequest({ text: 'x' }, env);
    await dryRunSplit(r.id, { env, fetchImpl: model(jobs(), 'First proposal').fetchImpl });
    let release!: () => void;
    let started!: () => void;
    const gate = new Promise<void>((res) => { release = res; });
    const entered = new Promise<void>((res) => { started = res; });
    const inner = model(jobs(), 'Second proposal');
    const running = dryRunSplit(r.id, { env, fetchImpl: async (u, init) => {
      started();
      await gate;
      return inner.fetchImpl(u, init);
    } });
    await entered;
    await expect(markReadyForPushGo(r.id, env)).rejects.toMatchObject({ status: 409 });
    await expect(createRequest({ text: 'another' }, env)).rejects.toMatchObject({ status: 409 });
    await expect(saveRequest(r, env)).rejects.toMatchObject({ status: 409 });
    release();
    const second = await running;
    expect(second.split?.summary).toBe('Second proposal');
    const kept = await markReadyForPushGo(r.id, env, Date.now(), proposalHash(second.split!));
    expect(kept.status).toBe('ready_for_push_go');
    await expect(saveRequest(r, env)).rejects.toMatchObject({ status: 409 });
    await expect(dryRunSplit(r.id, { env, fetchImpl: model(jobs(), 'x').fetchImpl })).rejects.toMatchObject({ status: 409 });
    expect((await readRequest(r.id, env))?.status).toBe('ready_for_push_go');
  });

  it('keeps only the proposal the owner reviewed and revalidates it', async () => {
    const r = await createRequest({ text: 'x' }, env);
    const first = await dryRunSplit(r.id, { env, fetchImpl: model(jobs(), 'First').fetchImpl });
    const hash = proposalHash(first.split!);
    const second = await dryRunSplit(r.id, { env, fetchImpl: model(jobs(), 'Second').fetchImpl });
    await expect(markReadyForPushGo(r.id, env, Date.now(), hash)).rejects.toMatchObject({ status: 409 });
    const file = join(dir, r.id + '.json');
    const changed = { ...second, split: { ...second.split!, jobs: [{ ...second.split!.jobs[0], scope: ['lib/babylon'] }] } };
    writeFileSync(file, JSON.stringify(changed), { mode: 0o600 });
    await expect(markReadyForPushGo(r.id, env, Date.now(), proposalHash(changed.split))).rejects.toMatchObject({ status: 409 });
    expect((await readRequest(r.id, env))?.status).toBe('split');
  });
});
