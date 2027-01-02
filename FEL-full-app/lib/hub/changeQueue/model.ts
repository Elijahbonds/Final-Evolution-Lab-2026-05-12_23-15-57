/**
 * HUB CHANGE QUEUE: the local model client. Server-only.
 *
 * Talks only to the local OpenAI-compatible server on the Mac Mini at http://127.0.0.1:11435
 * (Qwen3-Coder for code, Gemma 4 for the plain-words summary). The address is pinned.
 * Calls run one after another. No key or other secret is read or sent. The reply is text; nothing here runs it.
 */
import 'server-only';
import { BodyTooLarge, readStreamBounded } from './httpBody';

type Env = Record<string, string | undefined>;

export const DEFAULT_MODEL_BASE_URL = 'http://127.0.0.1:11435';
export const DEFAULT_CODE_MODEL = 'qwen3-coder';
export const DEFAULT_SUMMARY_MODEL = 'gemma-4';
const TIMEOUT_MS = 120_000;
export const MAX_REPLY_BYTES = 64 * 1024;

export class ModelError extends Error {}

export function localModelBaseUrl(env: Env = process.env): string {
  const raw = env.HUB_CHANGE_QUEUE_MODEL_BASE_URL ?? '';
  if (raw !== '' && raw !== DEFAULT_MODEL_BASE_URL) {
    throw new ModelError('the local model address must be the pinned http loopback address http://127.0.0.1:11435');
  }
  return DEFAULT_MODEL_BASE_URL;
}

function modelName(v: string | undefined, fallback: string): string {
  const name = (v ?? '').trim() || fallback;
  if (!/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,119}$/.test(name)) throw new ModelError('the local model name is not valid');
  return name;
}
export function codeModelName(env: Env = process.env): string {
  return modelName(env.HUB_CHANGE_QUEUE_CODE_MODEL, DEFAULT_CODE_MODEL);
}
export function summaryModelName(env: Env = process.env): string {
  return modelName(env.HUB_CHANGE_QUEUE_SUMMARY_MODEL, DEFAULT_SUMMARY_MODEL);
}

export interface ChatMessage { role: 'system' | 'user'; content: string }
export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

let chain: Promise<unknown> = Promise.resolve();

/** One model call at a time in this process, so the code model and the summary model are never asked together. */
export function chatLocal(model: string, messages: ChatMessage[], opts: { env?: Env; fetchImpl?: FetchLike } = {}): Promise<string> {
  const run = chain.then(() => chatOnce(model, messages, opts));
  chain = run.catch(() => undefined);
  return run;
}

async function chatOnce(model: string, messages: ChatMessage[], opts: { env?: Env; fetchImpl?: FetchLike }): Promise<string> {
  const env = opts.env ?? process.env;
  const base = localModelBaseUrl(env);
  const f = opts.fetchImpl ?? fetch;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await f(base + '/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages, temperature: 0, max_tokens: 1500, stream: false }),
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
