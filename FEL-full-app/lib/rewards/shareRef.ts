/**
 * lib/rewards/shareRef.ts — the sharer's ?ref= link on every share sheet (lane/rewards-a, L8; rewards plan R31; owner 2026-12-17:
 * "include sharing the game as a way to earn rewards" — paid when a share BRINGS someone, never for the tap).
 *
 * The code comes from GET /api/marketing/referral, which hands a code to a VERIFIED ADULT only (REFERRAL-AGE-GATE-2): a teen,
 * an under-13, an unknown age, a guest or a failed read all get `code: null`, so their links carry no code. This module
 * adds the code only when the server gave one; it never makes one up, never reads an age itself, and pays nothing: a share
 * tap moves no Lab Credits, no shards and no XP (the pay is the sign-up's and week one's, lib/marketing/referral.ts and
 * lib/social/challenge-referral.ts, unchanged).
 *
 * Off with the knob rewards.shareRef at 0: no request, every link exactly as before.
 */
import { shareRefOn } from './switches';

/** A referral code as the server mints them (lib/marketing/referral.ts): letters and digits. Anything else is dropped. */
const CODE = /^[A-Z0-9]{4,16}$/;

/** Pure: the link with the sharer's code on it, or the link untouched when there is no valid code. */
export function linkWithRef(url: string, code: string | null | undefined): string {
  const c = (code ?? '').toUpperCase();
  if (!CODE.test(c) || !url) return url;
  try {
    const abs = /^[a-z]+:\/\//i.test(url);
    const u = new URL(url, 'https://fel.invalid');
    if (u.searchParams.has('ref')) return url;   // a link that already names a referrer keeps it
    u.searchParams.set('ref', c);
    return abs ? u.toString() : `${u.pathname}${u.search}${u.hash}`;
  } catch {
    return url;
  }
}

/** Pure: the home link a "Share FEL" tap sends. */
export function homeShareLink(origin: string, code: string | null | undefined): string {
  return linkWithRef(`${origin.replace(/\/$/, '')}/`, code);
}

export interface ShareRefStats { code: string | null; conversions: number }

let cached: ShareRefStats | null = null;
let pending: Promise<ShareRefStats | null> | null = null;
const listeners = new Set<(s: ShareRefStats | null) => void>();

/** Fetch the caller's code once a page (deduped). Resolves null when off, signed out, or not a verified adult. */
export function primeShareRef(): Promise<ShareRefStats | null> {
  if (!shareRefOn() || typeof fetch !== 'function') return Promise.resolve(null);
  if (cached) return Promise.resolve(cached);
  if (!pending) {
    pending = fetch('/api/marketing/referral', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { code?: unknown; conversions?: unknown } | null) => {
        const code = typeof j?.code === 'string' && CODE.test(j.code.toUpperCase()) ? j.code.toUpperCase() : null;
        cached = { code, conversions: code && typeof j?.conversions === 'number' ? Math.max(0, Math.floor(j.conversions)) : 0 };
        for (const l of listeners) l(cached);
        return cached;
      })
      .catch(() => null);
  }
  return pending;
}

/** The code already fetched this page, or null. Sync, so a share can run inside the tap. */
export function shareRefCode(): string | null {
  return shareRefOn() ? cached?.code ?? null : null;
}

/** Any share link, with the sharer's code when they have one (a verified adult, already fetched). Starts the fetch for the
 *  next share when it has not run yet. */
export function withRef(url: string): string {
  if (!shareRefOn()) return url;
  if (!cached) void primeShareRef();
  return linkWithRef(url, shareRefCode());
}

export function onShareRef(fn: (s: ShareRefStats | null) => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** Tests only. */
export function __resetShareRef(): void { cached = null; pending = null; listeners.clear(); }

/** The sharer's home link with their code, for a share that has no link of its own (a clip, a card's text), or null when
 *  there is no code to carry. Never fetches: a share sheet adds it only when the code is already here. */
export function refHomeLink(origin: string): string | null {
  const code = shareRefCode();
  return code && origin ? homeShareLink(origin, code) : null;
}
