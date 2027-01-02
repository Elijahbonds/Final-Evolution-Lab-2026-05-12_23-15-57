import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const state = vi.hoisted(() => ({
  flint: 'closed' as 'closed' | 'open' | 'error' | 'timeout' | 'throw' | 'close' | 'second-call' | 'summary',
  checks: [] as Array<{ host?: string; port?: number }>,
  destroyed: 0,
  snapshot: '/Users/elijahbonds/models/qwen3.5-9b-mlx-4bit-938d891' as string | null,
}));

vi.mock('node:net', () => {
  const connect = (opts: { host?: string; port?: number }) => {
    state.checks.push(opts);
    if (state.flint === 'throw') throw new Error('private socket detail');
    const socket = new EventEmitter() as EventEmitter & { destroy: () => void };
    socket.destroy = () => { state.destroyed += 1; };
    const mode = state.flint;
    queueMicrotask(() => {
      if (mode === 'open' || (mode === 'second-call' && state.checks.length >= 2) ||
          (mode === 'summary' && state.checks.length >= 3)) {
        socket.emit('connect');
      } else if (mode === 'closed' || mode === 'second-call' || mode === 'summary') {
        socket.emit('error', Object.assign(new Error('refused'), { code: 'ECONNREFUSED' }));
      } else if (mode === 'error') {
        socket.emit('error', Object.assign(new Error('private socket detail'), { code: 'EACCES' }));
      } else if (mode === 'close') {
        socket.emit('close');
      }
    });
    return socket;
  };
  return { default: { connect }, connect };
});

vi.mock('./modelConfig', () => ({
  PINNED_MODEL_ID: 'mlx-community/Qwen3.5-9B-MLX-4bit',
  get PINNED_MODEL_SNAPSHOT() { return state.snapshot; },
  PINNED_MODEL_REVISION: '938d8919941c6e7efd3c7150eff7fe9d12afa631',
}));

import { chatLocal, codeModelName, localModelBaseUrl, summaryModelName } from './model';
import { createRequest, readRequest } from './store';
import { dryRunSplit } from './splitter';

const SNAPSHOT = '/Users/elijahbonds/models/qwen3.5-9b-mlx-4bit-938d891';
const ID = 'mlx-community/Qwen3.5-9B-MLX-4bit';
const SPLIT = JSON.stringify({ jobs: [{ title: 'Menu', detail: '', scope: ['components/menu/menu.tsx'] }] });

let dir = '';
let env: Record<string, string | undefined>;
beforeEach(() => {
  state.flint = 'closed';
  state.checks = [];
  state.destroyed = 0;
  state.snapshot = SNAPSHOT;
  dir = mkdtempSync(join(tmpdir(), 'change-queue-model-pin-'));
  env = { HUB_CHANGE_QUEUE_DIR: dir };
});
afterEach(() => { vi.useRealTimers(); });

function server(list: unknown = { data: [{ id: SNAPSHOT }] }, status = 200) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  let posts = 0;
  const fetchImpl = async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    if (init.method === 'GET') {
      const body = typeof list === 'string' ? list : JSON.stringify(list);
      return new Response(body, { status });
    }
    posts += 1;
    return new Response(JSON.stringify({ choices: [{ message: { content: posts === 1 ? SPLIT : 'One job.' } }] }));
  };
  return { calls, fetchImpl, posts: () => calls.filter((c) => c.init.method === 'POST') };
}

describe('pinned Qwen3.5-9B endpoint and model', () => {
  it('uses the constants from crew runner r9.3.1', async () => {
    const actual = await vi.importActual<typeof import('./modelConfig')>('./modelConfig');
    expect(actual.PINNED_MODEL_SNAPSHOT).toBe(SNAPSHOT);
    expect(actual.PINNED_MODEL_ID).toBe(ID);
    expect(localModelBaseUrl({})).toBe('http://127.0.0.1:11440');
    expect(() => localModelBaseUrl({ HUB_CHANGE_QUEUE_MODEL_BASE_URL: 'http://127.0.0.1:11435' })).toThrow();
    expect(codeModelName({})).toBe(SNAPSHOT);
    expect(summaryModelName({})).toBe(SNAPSHOT);
  });

  it.each([SNAPSHOT, ID])('accepts an exact served model %s and sends the snapshot', async (served) => {
    const s = server({ data: [{ id: served }] });
    const r = await createRequest({ text: 'Make the menu larger' }, env);
    const out = await dryRunSplit(r.id, { env, fetchImpl: s.fetchImpl });
    expect(out.status).toBe('split');
    expect(out.split?.codeModel).toBe(SNAPSHOT);
    expect(out.split?.summaryModel).toBe(SNAPSHOT);
    expect(s.calls.map((c) => c.url)).toEqual([
      'http://127.0.0.1:11440/v1/models',
      'http://127.0.0.1:11440/v1/chat/completions',
      'http://127.0.0.1:11440/v1/models',
      'http://127.0.0.1:11440/v1/chat/completions',
    ]);
    for (const c of s.calls) expect(c.init.redirect).toBe('error');
    for (const c of s.posts()) {
      const body = JSON.parse(String(c.init.body));
      expect(body.model).toBe(SNAPSHOT);
      expect(body.chat_template_kwargs).toEqual({ enable_thinking: false });
    }
    expect(state.checks.length).toBeGreaterThanOrEqual(2);
    for (const c of state.checks) expect(c).toEqual({ host: '127.0.0.1', port: 8082 });
    expect(state.destroyed).toBe(state.checks.length);
  });

  it.each([
    ['missing list', {}],
    ['empty list', { data: [] }],
    ['invalid JSON', 'not json'],
    ['error', { error: 'private detail', data: [{ id: SNAPSHOT }] }],
    ['suffix of snapshot', { data: [{ id: SNAPSHOT + '-other' }] }],
    ['prefix of snapshot', { data: [{ id: 'x' + SNAPSHOT }] }],
    ['short snapshot', { data: [{ id: 'qwen3.5-9b-mlx-4bit-938d891' }] }],
    ['suffix of id', { data: [{ id: ID + '-extra' }] }],
    ['short id', { data: [{ id: 'Qwen3.5-9B-MLX-4bit' }] }],
    ['different case', { data: [{ id: ID.toLowerCase() }] }],
    ['whitespace', { data: [{ id: SNAPSHOT + ' ' }] }],
    ['mixed models', { data: [{ id: SNAPSHOT }, { id: 'flint' }] }],
    ['non-string', { data: [{ id: [SNAPSHOT] }] }],
    ['null entry', { data: [null] }],
  ])('refuses %s and leaves the request queued', async (_name, list) => {
    const s = server(list);
    const r = await createRequest({ text: 'x' }, env);
    const file = join(dir, r.id + '.json');
    const before = readFileSync(file, 'utf8');
    await expect(dryRunSplit(r.id, { env, fetchImpl: s.fetchImpl })).rejects.toMatchObject({
      message: 'INFRA_MODEL_MISMATCH', status: 503,
    });
    expect(s.posts()).toHaveLength(0);
    expect(readFileSync(file, 'utf8')).toBe(before);
    expect((await readRequest(r.id, env))?.status).toBe('queued');
  });

  it('refuses an unsuccessful or oversized model list', async () => {
    for (const s of [server({ data: [{ id: SNAPSHOT }] }, 500), server('x'.repeat(64 * 1024 + 1))]) {
      await expect(chatLocal(SNAPSHOT, [], { env, fetchImpl: s.fetchImpl })).rejects.toThrow('INFRA_MODEL_MISMATCH');
      expect(s.posts()).toHaveLength(0);
    }
  });

  it.each([null, '', '   '])('fails closed when the snapshot constant is %j', async (value) => {
    state.snapshot = value;
    const s = server({ data: [{ id: ID }] });
    const r = await createRequest({ text: 'x' }, env);
    await expect(dryRunSplit(r.id, { env, fetchImpl: s.fetchImpl })).rejects.toMatchObject({
      message: 'INFRA_MODEL_SNAPSHOT_UNSET', status: 503,
    });
    await expect(chatLocal(SNAPSHOT, [], { env, fetchImpl: s.fetchImpl })).rejects.toThrow('INFRA_MODEL_SNAPSHOT_UNSET');
    expect(s.calls).toHaveLength(0);
    expect((await readRequest(r.id, env))?.status).toBe('queued');
  });

  it('refuses any other configured or requested model', async () => {
    const s = server();
    for (const other of ['qwen3-coder', 'gemma-4', ID, SNAPSHOT + '/']) {
      await expect(chatLocal(other, [], { env, fetchImpl: s.fetchImpl })).rejects.toThrow('the local model name is not valid');
      const e1 = { ...env, HUB_CHANGE_QUEUE_CODE_MODEL: other };
      const e2 = { ...env, HUB_CHANGE_QUEUE_SUMMARY_MODEL: other };
      expect(() => codeModelName(e1)).toThrow();
      expect(() => summaryModelName(e2)).toThrow();
    }
    expect(s.calls).toHaveLength(0);
  });
});

describe('Flint conflict guard', () => {
  it.each([
    ['open', 'INFRA_FLINT_CONFLICT'],
    ['error', 'INFRA_FLINT_CHECK_FAILED'],
    ['throw', 'INFRA_FLINT_CHECK_FAILED'],
    ['close', 'INFRA_FLINT_CHECK_FAILED'],
  ] as const)('fails closed when the Flint check is %s', async (mode, code) => {
    state.flint = mode;
    const s = server();
    const r = await createRequest({ text: 'x' }, env);
    const file = join(dir, r.id + '.json');
    const before = readFileSync(file, 'utf8');
    await expect(dryRunSplit(r.id, { env, fetchImpl: s.fetchImpl })).rejects.toMatchObject({ message: code, status: 503 });
    expect(state.checks).toEqual([{ host: '127.0.0.1', port: 8082 }]);
    expect(s.calls).toHaveLength(0);
    expect(readFileSync(file, 'utf8')).toBe(before);

    // The same request can be processed once Flint is no longer serving.
    state.flint = 'closed';
    expect((await dryRunSplit(r.id, { env, fetchImpl: s.fetchImpl })).status).toBe('split');
  });

  it('fails closed when the Flint check times out', async () => {
    state.flint = 'timeout';
    vi.useFakeTimers();
    const s = server();
    const result = expect(chatLocal(SNAPSHOT, [], { env, fetchImpl: s.fetchImpl })).rejects.toThrow('INFRA_FLINT_CHECK_FAILED');
    await vi.advanceTimersByTimeAsync(1000);
    await result;
    expect(s.calls).toHaveLength(0);
    expect(state.destroyed).toBe(1);
  });

  it('sends no completion when Flint starts after the model list check', async () => {
    state.flint = 'second-call';
    const s = server();
    const r = await createRequest({ text: 'x' }, env);
    await expect(dryRunSplit(r.id, { env, fetchImpl: s.fetchImpl })).rejects.toThrow('INFRA_FLINT_CONFLICT');
    expect(s.posts()).toHaveLength(0);
    expect((await readRequest(r.id, env))?.status).toBe('queued');
  });

  it('keeps the previous request unchanged when Flint starts before the summary', async () => {
    const r = await createRequest({ text: 'x' }, env);
    const file = join(dir, r.id + '.json');
    const before = readFileSync(file, 'utf8');
    state.flint = 'summary';
    await expect(dryRunSplit(r.id, { env, fetchImpl: server().fetchImpl })).rejects.toThrow('INFRA_FLINT_CONFLICT');
    expect(readFileSync(file, 'utf8')).toBe(before);

    state.flint = 'closed';
    await dryRunSplit(r.id, { env, fetchImpl: server().fetchImpl });
    const existing = readFileSync(file, 'utf8');
    state.checks = [];
    state.flint = 'open';
    await expect(dryRunSplit(r.id, { env, fetchImpl: server().fetchImpl })).rejects.toThrow('INFRA_FLINT_CONFLICT');
    expect(readFileSync(file, 'utf8')).toBe(existing);
  });
});

describe('refusals before network and model-list timeout', () => {
  it.each([
    'http://127.0.0.1:11435',
    'http://localhost:11440',
    'http://[::1]:11440',
    'http://127.0.0.1:11440/',
    'http://127.0.0.1:11440/v1',
    'https://127.0.0.1:11440',
  ])('refuses endpoint %s before any network call', async (url) => {
    const s = server();
    const r = await createRequest({ text: 'x' }, env);
    await expect(dryRunSplit(r.id, {
      env: { ...env, HUB_CHANGE_QUEUE_MODEL_BASE_URL: url }, fetchImpl: s.fetchImpl,
    })).rejects.toThrow();
    await expect(chatLocal(SNAPSHOT, [], {
      env: { ...env, HUB_CHANGE_QUEUE_MODEL_BASE_URL: url }, fetchImpl: s.fetchImpl,
    })).rejects.toThrow();
    expect(s.calls).toHaveLength(0);
    expect(state.checks).toHaveLength(0);
  });

  it('sends no authorization or API key headers', async () => {
    const s = server();
    await chatLocal(SNAPSHOT, [], { env, fetchImpl: s.fetchImpl });
    expect(s.calls.map((c) => Object.keys(c.init.headers as Record<string, string>).sort())).toEqual([
      ['Accept'], ['Content-Type'],
    ]);
  });

  it('accepts the pinned snapshot or id in path or root', async () => {
    for (const entry of [{ path: SNAPSHOT }, { root: SNAPSHOT }, { path: ID }, { root: ID }]) {
      const s = server({ data: [entry] });
      await chatLocal(SNAPSHOT, [], { env, fetchImpl: s.fetchImpl });
      expect(s.posts()).toHaveLength(1);
    }
  });

  it('fails closed when listing models times out', async () => {
    vi.useFakeTimers();
    const calls: string[] = [];
    const fetchImpl = (url: string, init: RequestInit) => {
      calls.push(url);
      return new Promise<Response>((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      });
    };
    const result = expect(chatLocal(SNAPSHOT, [], { env, fetchImpl })).rejects.toThrow('INFRA_MODEL_MISMATCH');
    await vi.advanceTimersByTimeAsync(120000);
    await result;
    expect(calls).toEqual(['http://127.0.0.1:11440/v1/models']);
  });
});
