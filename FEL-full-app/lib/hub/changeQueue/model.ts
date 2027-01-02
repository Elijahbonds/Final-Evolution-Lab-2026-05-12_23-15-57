/**
 * HUB CHANGE QUEUE: the local model client. Server-only.
 *
 * Talks only to a local OpenAI-compatible server on the Mac Mini (Qwen3-Coder for code, Gemma 4 for the plain-words
 * summary). The base URL must be loopback (127.0.0.1, localhost or [::1]) over http, with no user name or password
 * in it; anything else is refused before a request is made, so prompts never leave the machine.
 *
 *   HUB_CHANGE_QUEUE_MODEL_BASE_URL   default http://127.0.0.1:11435
 *   HUB_CHANGE_QUEUE_CODE_MODEL       default qwen3-coder
 *   HUB_CHANGE_QUEUE_SUMMARY_MODEL    default gemma-4
 *
 * The two models are never loaded together: calls go one after another through a single in-process chain, and the
 * file lock in store.ts keeps two requests from splitting at once. No API key or other secret is read or sent.
 * The reply is returned as text; nothing here runs it.
 */
import 'server-only';

type Env = Record<string, string | undefined>;

export const DEFAULT_MODEL_BASE_URL = 'http://127.0.0.1:11435';
export const DEFAULT_CODE_MODEL = 'qwen3-coder';
export const DEFAULT_SUMMARY_MODEL = 'gemma-4';
const TIMEOUT_MS = 120_000;
const MAX_REPLY_BYTES = 64 * 1024;

export class ModelError extends Error {}

export function localModelBaseUrl(env: Env = process.env): string {
  const raw = (env.HUB_CHANGE_QUEUE_MODEL_BASE_URL ?? '').trim() || DEFAULT_MODEL_BASE_URL;
  let u: URL;
  try { u = new URL(raw); } catch { throw new ModelError('the local model address is not a valid URL'); }
  const host = u.hostname.toLowerCase();
  if (u.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(host) || u.username || u.password || u.search || u.hash) {
    throw new ModelError('the local model address must be a plain http loopback address');
  }
  return u.origin + u.pathname.replace(/\/+$/, '');
}

export function codeModelName(env: Env = process.env): string {
  return (env.HUB_CHANGE_QUEUE_CODE_MODEL ?? '').trim() || DEFAULT_CODE_MODEL;
}
export function summaryModelName(env: Env = process.env): string {
  return (env.HUB_CHANGE_QUEUE_SUMMARY_MODEL ?? '').trim() || DEFAULT_SUMMARY_MODEL;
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
    if (!res.ok) throw new ModelError('the local model answered ' + res.status);
    const text = await res.text();
    if (text.length > MAX_REPLY_BYTES) throw new ModelError('the local model reply is too large');
    const json = JSON.parse(text) as { choices?: Array<{ message?: { content?: unknown } }> };
    const content = json.choices?.[0]?.message?.content;
    if (typeof content !== 'string') throw new ModelError('the local model reply had no text');
    return content;
  } catch (e) {
    if (e instanceof ModelError) throw e;
    throw new ModelError('the local model could not be reached');
  } finally {
    clearTimeout(timer);
  }
}
