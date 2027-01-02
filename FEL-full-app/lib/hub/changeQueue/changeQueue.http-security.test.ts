import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { createRequest, MAX_SCREENSHOT_BYTES, readRequest } from './store';
import { chatLocal, localModelBaseUrl, MAX_REPLY_BYTES } from './model';
import { dryRunSplit, proposalHash } from './splitter';
import { readStreamBounded, BodyTooLarge } from './httpBody';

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

const session = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('next-auth', () => ({ getServerSession: session.get }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));

// Synthetic address used only by these tests.
const owner = ['pinned-owner', 'example.invalid'].join('@');
let env: Record<string, string | undefined>;
const origin = { 'sec-fetch-site': 'same-origin' };

beforeEach(() => {
  const dir = mkdtempSync(join(tmpdir(), 'change-queue-http-'));
  env = { HUB_CHANGE_QUEUE_DIR: dir };
  vi.stubEnv('NODE_ENV', 'test');
  vi.stubEnv('HUB_CHANGE_QUEUE_ENABLED', '1');
  vi.stubEnv('HUB_CHANGE_QUEUE_DIR', dir);
  vi.stubEnv('MINI_CONTROL_OWNER_EMAIL', owner);
  vi.stubEnv('HUB_CHANGE_QUEUE_MODEL_BASE_URL', '');
  session.get.mockResolvedValue({ user: { role: 'admin', email: owner } });
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

function counted(total: number, chunk = 64 * 1024) {
  const state = { pulled: 0, cancelled: false };
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (state.pulled >= total) { controller.close(); return; }
      const n = Math.min(chunk, total - state.pulled);
      state.pulled += n;
      controller.enqueue(new Uint8Array(n).fill(97));
    },
    cancel() { state.cancelled = true; },
  }, { highWaterMark: 0 });
  return { stream, state };
}

function streamRequest(url: string, stream: ReadableStream<Uint8Array>, headers: Record<string, string>): Request {
  return new Request(url, { method: 'POST', headers: { ...origin, ...headers }, body: stream, duplex: 'half' } as RequestInit);
}

const splitReply = JSON.stringify({ jobs: [{ title: 'Menu', detail: '', scope: ['components/menu/menu.tsx'] }] });
async function makeSplit() {
  const r = await createRequest({ text: 'Menu' }, env);
  let i = 0;
  const out = await dryRunSplit(r.id, { env, fetchImpl: async (u, init) => {
    const preflight = pinnedPreflight(u);
    if (preflight) return preflight;
    expectPinned(JSON.parse(String(init.body)));
    return new Response(JSON.stringify({ choices: [{ message: { content: i++ === 0 ? splitReply : 'One job.' } }] }));
  } });
  return out;
}

describe('streaming limits', () => {
  it('stops reading and cancels as soon as the byte limit is exceeded', async () => {
    const { stream, state } = counted(10000, 10);
    await expect(readStreamBounded({ headers: new Headers(), body: stream }, 25)).rejects.toBeInstanceOf(BodyTooLarge);
    expect(state.cancelled).toBe(true);
    expect(state.pulled).toBe(30);
  });

  it('accepts a body exactly at the limit', async () => {
    const { stream } = counted(30, 10);
    expect((await readStreamBounded({ headers: new Headers(), body: stream }, 30)).length).toBe(30);
  });

  it('cancels an oversized upload without relying on Content-Length', async () => {
    const api = await import('@/app/api/owner/change-queue/route');
    const total = 20 * 1024 * 1024;
    const { stream, state } = counted(total, 1024 * 1024);
    const res = await api.POST(streamRequest('http://localhost/api/owner/change-queue', stream, {
      'content-type': 'multipart/form-data; boundary=x',
    }));
    expect(res.status).toBe(413);
    expect(state.cancelled).toBe(true);
    expect(state.pulled).toBeLessThan(total);
    expect(state.pulled).toBeLessThanOrEqual(MAX_SCREENSHOT_BYTES + 64 * 1024 + 1024 * 1024);
  });

  it('cancels an oversized model response while streaming', async () => {
    const { stream, state } = counted(MAX_REPLY_BYTES * 10, 1024);
    await expect(chatLocal(PINNED, [], { env, fetchImpl: async (u, init) => {
      const preflight = pinnedPreflight(u);
      if (preflight) return preflight;
      expectPinned(JSON.parse(String(init.body)));
      return new Response(stream);
    } }))
      .rejects.toThrow('the local model reply is too large');
    expect(state.cancelled).toBe(true);
    expect(state.pulled).toBeLessThanOrEqual(MAX_REPLY_BYTES + 2048);
  });

  it('pins the model client to the exact local address', async () => {
    const urls: string[] = [];
    const fetchImpl = async (url: string, init?: RequestInit) => {
      urls.push(url);
      const preflight = pinnedPreflight(url);
      if (preflight) return preflight;
      expectPinned(JSON.parse(String(init?.body)));
      return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }));
    };
    await chatLocal(PINNED, [], { env, fetchImpl });
    expect(urls).toEqual(['http://127.0.0.1:11440/v1/models', 'http://127.0.0.1:11440/v1/chat/completions']);
    for (const bad of [
      'http://localhost:11435', 'http://[::1]:11435', 'http://127.0.0.1:11434', 'https://127.0.0.1:11435',
      'http://127.0.0.1:11435/', 'http://127.0.0.1:11435/other', 'https://api.example.com',
      'http://127.0.0.1:11435',
    ]) {
      expect(() => localModelBaseUrl({ HUB_CHANGE_QUEUE_MODEL_BASE_URL: bad })).toThrow();
      await expect(chatLocal(PINNED, [], { env: { HUB_CHANGE_QUEUE_MODEL_BASE_URL: bad }, fetchImpl })).rejects.toThrow();
    }
    expect(urls).toHaveLength(2);
  });
});

describe('action content types', () => {
  it.each(['split', 'keep'])('requires exact application/json for %s', async (action) => {
    const r = await makeSplit();
    const route = await import('@/app/api/owner/change-queue/[id]/[action]/route');
    const ctx = () => ({ params: Promise.resolve({ id: r.id, action }) });
    const body = JSON.stringify(action === 'keep' ? { proposal: proposalHash(r.split!) } : {});
    const fetched = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: splitReply } }] })));
    vi.stubGlobal('fetch', fetched);
    for (const type of [undefined, 'text/plain', 'application/x-www-form-urlencoded', 'application/json-patch+json',
      'application/json; charset=utf-8', 'application/json, text/plain', 'text/json', 'APPLICATION/JSON']) {
      const headers: Record<string, string> = { ...origin };
      if (type) headers['content-type'] = type;
      const res = await route.POST(new Request('http://localhost/x', { method: 'POST', headers, body: new TextEncoder().encode(body) }), ctx());
      expect(res.status, String(type)).toBe(415);
    }
    expect(fetched).not.toHaveBeenCalled();
    expect((await readRequest(r.id, env))?.status).toBe('split');

    let i = 0;
    fetched.mockImplementation(async (...args: unknown[]) => {
      const preflight = pinnedPreflight(String(args[0]));
      if (preflight) return preflight;
      expectPinned(JSON.parse(String((args[1] as RequestInit).body)));
      return new Response(JSON.stringify({ choices: [{ message: { content: i++ === 0 ? splitReply : 'One job.' } }] }));
    });
    const ok = await route.POST(new Request('http://localhost/x', {
      method: 'POST', headers: { ...origin, 'content-type': 'application/json' }, body,
    }), ctx());
    expect(ok.status).toBe(200);
  });

  it('requires the reviewed proposal hash for Keep', async () => {
    const r = await makeSplit();
    const route = await import('@/app/api/owner/change-queue/[id]/[action]/route');
    const res = await route.POST(new Request('http://localhost/x', {
      method: 'POST', headers: { ...origin, 'content-type': 'application/json' }, body: '{}',
    }), { params: Promise.resolve({ id: r.id, action: 'keep' }) });
    expect(res.status).toBe(400);
    expect((await readRequest(r.id, env))?.status).toBe('split');
  });
});

describe('screenshot response', () => {
  it.each([
    ['png', 'image/png', 'png'], ['jpeg', 'image/jpeg', 'jpg'], ['webp', 'image/webp', 'webp'],
  ] as const)('sets Content-Disposition for %s', async (format, type, ext) => {
    const image = await sharp({ create: { width: 2, height: 2, channels: 3, background: '#000000' } }).toFormat(format).toBuffer();
    const r = await createRequest({ text: 'x', screenshot: image }, env);
    const route = await import('@/app/api/owner/change-queue/[id]/screenshot/route');
    const res = await route.GET(new Request('http://localhost/x', { headers: origin }), { params: Promise.resolve({ id: r.id }) });
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe(type);
    expect(res.headers.get('Content-Disposition')).toBe('inline; filename="' + r.id + '.' + ext + '"');
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(res.headers.get('Cross-Origin-Resource-Policy')).toBe('same-origin');
  });
});
