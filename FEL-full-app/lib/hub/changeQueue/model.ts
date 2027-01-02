/**
 * HUB CHANGE QUEUE: the local model client. Server-only.
 *
 * Talks only to the local OpenAI-compatible server on the Mac Mini at http://127.0.0.1:11440
 * (the pinned Qwen3.5-9B snapshot, for both the split and the summary). Calls run one after another.
 * No key or other secret is read or sent. The reply is text; nothing here runs it.
 */
import 'server-only';
import { BodyTooLarge, readStreamBounded } from './httpBody';
import { assertFlintNotServing } from './flintGuard';
import { PINNED_MODEL_ID, PINNED_MODEL_SNAPSHOT } from './modelConfig';

type Env = Record<string, string | undefined>;

export const DEFAULT_MODEL_BASE_URL = 'http://127.0.0.1:11440';
const TIMEOUT_MS = 120_000;
export const MAX_REPLY_BYTES = 64 * 1024;
export const MODEL_PREFLIGHT_CODES = [
  'INFRA_FLINT_CONFLICT', 'INFRA_FLINT_CHECK_FAILED', 'INFRA_MODEL_MISMATCH', 'INFRA_MODEL_SNAPSHOT_UNSET',
] as const;
export type ModelPreflightCode = typeof MODEL_PREFLIGHT_CODES[number];

export class ModelError extends Error {}
export class ModelPreflightError extends ModelError {
  constructor(readonly code: ModelPreflightCode) { super(code); }
}

export function localModelBaseUrl(env: Env = process.env): string {
  const raw = env.HUB_CHANGE_QUEUE_MODEL_BASE_URL ?? '';
  if (raw !== '' && raw !== DEFAULT_MODEL_BASE_URL) {
    throw new ModelError('the local model address must be the pinned http loopback address http://127.0.0.1:11440');
  }
  return DEFAULT_MODEL_BASE_URL;
}

function requiredSnapshot(): string {
  const snapshot = PINNED_MODEL_SNAPSHOT;
  if (typeof snapshot !== 'string' || snapshot.trim() === '') throw new ModelPreflightError('INFRA_MODEL_SNAPSHOT_UNSET');
  return snapshot;
}

function modelName(v: string | undefined): string {
  const snapshot = requiredSnapshot();
  if (v !== undefined && v !== '' && v !== snapshot) throw new ModelError('the local model name is not valid');
  return snapshot;
}
export function codeModelName(env: Env = process.env): string {
  return modelName(env.HUB_CHANGE_QUEUE_CODE_MODEL);
}
export function summaryModelName(env: Env = process.env): string {
  return modelName(env.HUB_CHANGE_QUEUE_SUMMARY_MODEL);
}

export interface ChatMessage { role: 'system' | 'user'; content: string }
export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;
type ChatOptions = { env?: Env; fetchImpl?: FetchLike };

let chain: Promise<unknown> = Promise.resolve();

/** One model call at a time in this process, so the split and summary calls never overlap. */
export function chatLocal(model: string, messages: ChatMessage[], opts: ChatOptions = {}): Promise<string> {
  const run = chain.then(() => chatOnce(model, messages, opts));
  chain = run.catch(() => undefined);
  return run;
}

async function checkFlint(): Promise<void> {
  try {
    await assertFlintNotServing();
  } catch (e) {
    throw new ModelPreflightError(e instanceof Error && e.message === 'INFRA_FLINT_CONFLICT'
      ? 'INFRA_FLINT_CONFLICT' : 'INFRA_FLINT_CHECK_FAILED');
  }
}

async function verifyServedModel(f: FetchLike, base: string, snapshot: string, signal: AbortSignal): Promise<void> {
  try {
    const res = await f(base + '/v1/models', {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
      cache: 'no-store',
      redirect: 'error',
    });
    if (res.status !== 200) {
      void res.body?.cancel().catch(() => undefined);
      throw new ModelPreflightError('INFRA_MODEL_MISMATCH');
    }
    const body = await readStreamBounded(res, MAX_REPLY_BYTES);
    const data = JSON.parse(body.toString('utf8')) as { data?: unknown; error?: unknown } | null;
    if (!data || data.error || !Array.isArray(data.data) || data.data.length === 0) {
      throw new ModelPreflightError('INFRA_MODEL_MISMATCH');
    }
    const matches = (value: unknown): boolean =>
      typeof value === 'string' && (value === snapshot || value === PINNED_MODEL_ID);
    // Like crew runner r9.3.1, refuse a mixed list: it cannot prove which model will answer.
    const pinned = data.data.every((entry: unknown) => {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return false;
      const e = entry as Record<string, unknown>;
      return matches(e.id) || matches(e.path) || matches(e.root);
    });
    if (!pinned) throw new ModelPreflightError('INFRA_MODEL_MISMATCH');
  } catch {
    throw new ModelPreflightError('INFRA_MODEL_MISMATCH');
  }
}

async function chatOnce(model: string, messages: ChatMessage[], opts: ChatOptions): Promise<string> {
  const env = opts.env ?? process.env;
  const base = localModelBaseUrl(env);
  const snapshot = requiredSnapshot();
  if (model !== snapshot) throw new ModelError('the local model name is not valid');
  const f = opts.fetchImpl ?? fetch;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    await checkFlint();
    await verifyServedModel(f, base, snapshot, ctrl.signal);
    await checkFlint();
    const res = await f(base + '/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: snapshot, messages, temperature: 0, max_tokens: 1500, stream: false, chat_template_kwargs: { enable_thinking: false } }),
      signal: ctrl.signal,
      cache: 'no-store',
      redirect: 'error',
    });
    if (!res.ok) {
      void res.body?.cancel().catch(() => undefined);
      throw new ModelError('the local model returned an error');
    }
    let body: Buffer;
    try {
      body = await readStreamBounded(res, MAX_REPLY_BYTES);
    } catch (e) {
      ctrl.abort();
      if (e instanceof BodyTooLarge) throw new ModelError('the local model reply is too large');
      throw e;
    }
    let json: { choices?: Array<{ message?: { content?: unknown } }> };
    try {
      json = JSON.parse(body.toString('utf8')) as typeof json;
    } catch {
      throw new ModelError('the local model reply was not valid');
    }
    const content = json?.choices?.[0]?.message?.content;
    if (typeof content !== 'string') throw new ModelError('the local model reply had no text');
    return content;
  } catch (e) {
    if (e instanceof ModelError) throw e;
    throw new ModelError('the local model could not be reached');
  } finally {
    clearTimeout(timer);
  }
}
