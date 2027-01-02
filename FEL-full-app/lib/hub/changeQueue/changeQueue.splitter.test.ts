import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequest, readRequest } from './store';
import { dryRunSplit, markReadyForPushGo, splitMessages } from './splitter';
import { lockedRuleFor, MAX_JOBS, unsafeScopeReason, validateSplit } from './locked';
import { localModelBaseUrl } from './model';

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

let qdir = '';
let env: Record<string, string | undefined>;

beforeEach(() => {
  qdir = mkdtempSync(join(tmpdir(), 'change-queue-split-'));
  env = { HUB_CHANGE_QUEUE_DIR: qdir };
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

type Call = { url: string; body: { model: string; chat_template_kwargs?: unknown; messages: Array<{ role: string; content: string }> } };

/** A mocked local model: answers by model name. No network. */
function mockModel(answers: Record<string, string | Error>) {
  const calls: Call[] = [];
  let active = 0;
  let maxActive = 0;
  const fetchImpl = async (url: string, init: RequestInit) => {
    const preflight = pinnedPreflight(url);
    if (preflight) return preflight;
    active += 1; maxActive = Math.max(maxActive, active);
    await new Promise((r) => setTimeout(r, 5));
    const body = JSON.parse(String(init.body));
    calls.push({ url, body });
    active -= 1;
    expectPinned(body);
    const a = answers[calls.length === 1 ? 'qwen3-coder' : 'gemma-4'];
    if (a instanceof Error || a === undefined) return new Response('nope', { status: 503 });
    return new Response(JSON.stringify({ choices: [{ message: { content: a } }] }), { status: 200 });
  };
  return { fetchImpl, calls, maxActive: () => maxActive };
}

const job = (title: string, scope: string[]) => ({ title, detail: '', scope });

describe('splitter limit of 5', () => {
  it('keeps at most 5 jobs and counts the rest as dropped', () => {
    const v = validateSplit({ jobs: Array.from({ length: 8 }, (_, i) => job('job ' + i, ['components/menu/item' + i + '.tsx'])) });
    expect(MAX_JOBS).toBe(5);
    expect(v.jobs).toHaveLength(5);
    expect(v.jobs.map((j) => j.n)).toEqual([1, 2, 3, 4, 5]);
    expect(v.droppedOverLimit).toBe(3);
  });

  it('stores at most 5 proposed jobs from a dry-run', async () => {
    const r = await createRequest({ text: 'refresh the menus' }, env);
    const m = mockModel({
      'qwen3-coder': JSON.stringify({ jobs: Array.from({ length: 7 }, (_, i) => job('job ' + i, ['components/menu/m' + i + '.tsx'])) }),
      'gemma-4': 'Seven small menu jobs were proposed; five are kept.',
    });
    const out = await dryRunSplit(r.id, { env, fetchImpl: m.fetchImpl });
    expect(out.split?.jobs).toHaveLength(5);
    expect(out.split?.droppedOverLimit).toBe(2);
  });
});

describe('locked-file rejection', () => {
  const locked: Array<[string, string]> = [
    ['DunkMode.ts', 'lib/babylon/modes/DunkMode.ts'],
    ['DunkContact.ts', 'lib/babylon/dunk/DunkContact.ts'],
    ['app/play/dunk', 'app/play/dunk/page.tsx'],
    ['dunkduel', 'app/play/dunkduel/_components/prove-it.tsx'],
    ['contest mode', 'lib/babylon/modes/DunkContestMode.ts'],
    ['KarateEndlessMode', 'lib/babylon/modes/KarateEndlessMode.ts'],
    ['RimPlay.ts', 'lib/babylon/RimPlay.ts'],
    ['HoopJuice.ts', 'lib/babylon/HoopJuice.ts'],
    ['AI Studio', 'lib/ai-studio/publish.ts'],
  ];
  it.each(locked)('rejects a job touching %s', (_name, file) => {
    const v = validateSplit({ jobs: [job('change it', [file]), job('safe', ['components/menu/menu.tsx'])] });
    expect(v.jobs.map((j) => j.title)).toEqual(['safe']);
    expect(v.rejected).toHaveLength(1);
    expect(v.rejected[0].reason).toMatch(/locked/);
  });

  it('rejects locked names in the title, odd casing, and encoded traversal', () => {
    expect(lockedRuleFor('Edit DUNKMODE')).toBe('dunk');
    const v = validateSplit({ jobs: [
      job('Tune the Karate endless mode', ['lib/x.ts']),
      job('sneaky', ['components/%2e%2e/dunk/page.tsx']),
      job('contest', ['lib/modes/contestRules.ts']),
    ] });
    expect(v.jobs).toHaveLength(0);
    expect(v.rejected).toHaveLength(3);
  });

  it('rejects unsafe scope paths', () => {
    for (const s of ['/etc/passwd', '../../secret', '~/Claude', 'C:\\x', 'https://example.com/a', 'a.ts; rm x', '$(x)']) {
      expect(unsafeScopeReason(s), s).not.toBeNull();
    }
    expect(unsafeScopeReason('components/menu/menu.tsx')).toBeNull();
    const v = validateSplit({ jobs: [job('escape', ['../../outside.ts']), job('no scope', [])] });
    expect(v.jobs).toHaveLength(0);
    expect(v.rejected).toHaveLength(2);
  });
});

describe('dry-run runs nothing', () => {
  it('only writes the proposal into the request file, calls the two models one after the other, and runs no command', async () => {
    // The splitter and its model client import no process-spawning module at all.
    for (const f of ['splitter.ts', 'model.ts', 'locked.ts', 'store.ts']) {
      const src = readFileSync(join(process.cwd(), 'lib/hub/changeQueue', f), 'utf8');
      expect(src, f).not.toMatch(/child_process|\bexecSync\b|\bspawn\b|\beval\(|new Function/);
    }
    const r = await createRequest({ text: 'Make the settings text larger' }, env);
    const before = readdirSync(qdir).filter((n) => !n.startsWith('.split.lock')).sort();
    const m = mockModel({
      'qwen3-coder': '```json\n' + JSON.stringify({ jobs: [job('Larger settings text', ['app/settings/page.tsx']), job('Dunk fix', ['lib/babylon/modes/DunkMode.ts'])] }) + '\n```',
      'gemma-4': 'One job makes the settings text larger. One job was rejected.',
    });
    const out = await dryRunSplit(r.id, { env, fetchImpl: m.fetchImpl });
    expect(out.status).toBe('split');
    expect(out.split?.dryRun).toBe(true);
    expect(out.split?.jobs.map((j) => j.title)).toEqual(['Larger settings text']);
    expect(out.split?.rejected).toHaveLength(1);
    expect(out.split?.summary).toMatch(/settings text larger/);
    expect(m.calls.map((c) => c.body.model)).toEqual([PINNED, PINNED]);
    expect(m.calls.every((c) => c.url === 'http://127.0.0.1:11440/v1/chat/completions')).toBe(true);
    expect(m.maxActive()).toBe(1);
    const after = readdirSync(qdir).filter((n) => !n.startsWith('.split.lock')).sort();
    expect(after).toEqual(before);
    expect((await readRequest(r.id, env))?.split?.jobs).toHaveLength(1);
  });

  it('never executes model output that looks like a command', async () => {
    const r = await createRequest({ text: 'x' }, env);
    const m = mockModel({ 'qwen3-coder': 'require("child_process").execSync("touch /tmp/pwned")', 'gemma-4': 'x' });
    await expect(dryRunSplit(r.id, { env, fetchImpl: m.fetchImpl })).rejects.toThrow(/not JSON/);
    expect(readdirSync(qdir).filter((n) => !n.startsWith('.split.lock'))).toEqual([r.id + '.json']);
    expect((await readRequest(r.id, env))?.status).toBe('split_failed');
  });

  it('puts only the request text in the prompt', () => {
    const msgs = splitMessages('Make the settings text larger');
    expect(msgs[1].content).toBe('Change request:\nMake the settings text larger');
    const src = readFileSync(join(process.cwd(), 'lib/hub/changeQueue/model.ts'), 'utf8');
    expect(src).not.toMatch(/API_KEY|SECRET|TOKEN|Authorization/);
  });

  it('refuses a model address that is not loopback', () => {
    expect(localModelBaseUrl({})).toBe('http://127.0.0.1:11440');
    expect(localModelBaseUrl({ HUB_CHANGE_QUEUE_MODEL_BASE_URL: 'http://127.0.0.1:11440' })).toBe('http://127.0.0.1:11440');
    expect(() => localModelBaseUrl({ HUB_CHANGE_QUEUE_MODEL_BASE_URL: 'http://localhost:11435/' })).toThrow(/loopback/);
    for (const bad of ['https://api.example.com', 'http://192.168.1.5:11435', 'http://user:pw@127.0.0.1:11435', 'file:///etc/passwd']) {
      expect(() => localModelBaseUrl({ HUB_CHANGE_QUEUE_MODEL_BASE_URL: bad }), bad).toThrow(/loopback/);
    }
  });

  it('refuses a second split while one is running', async () => {
    const r = await createRequest({ text: 'x' }, env);
    let release!: () => void;
    const gate = new Promise<void>((res) => { release = res; });
    let slowCalls = 0;
    const slow = async (u: string, init: RequestInit) => {
      const preflight = pinnedPreflight(u);
      if (preflight) return preflight;
      await gate;
      const body = JSON.parse(String(init.body));
      expectPinned(body);
      return new Response(JSON.stringify({ choices: [{ message: { content: slowCalls++ > 0 ? 'ok' : '{"jobs":[]}' } }] }), { status: 200 });
    };
    const first = dryRunSplit(r.id, { env, fetchImpl: slow });
    await new Promise((res) => setTimeout(res, 20));
    await expect(dryRunSplit(r.id, { env, fetchImpl: slow })).rejects.toMatchObject({ status: 409 });
    release();
    await first;
  });
});

describe('Keep', () => {
  it('marks a split request ready for push GO in the queue file only', async () => {
    const r = await createRequest({ text: 'x' }, env);
    await expect(markReadyForPushGo(r.id, env)).rejects.toMatchObject({ status: 409 });
    const m = mockModel({ 'qwen3-coder': JSON.stringify({ jobs: [job('a', ['app/settings/page.tsx'])] }), 'gemma-4': 'One job.' });
    await dryRunSplit(r.id, { env, fetchImpl: m.fetchImpl });
    const kept = await markReadyForPushGo(r.id, env);
    expect(kept.status).toBe('ready_for_push_go');
    expect((await readRequest(r.id, env))?.status).toBe('ready_for_push_go');
  });
});
