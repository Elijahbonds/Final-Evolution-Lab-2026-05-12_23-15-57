// STORY CLOUD SAVE: the device's half (owner 2026-12-03; docs/CLOUD-SAVE-OWNER-STEPS.md). The story page
// (app/play/adventure/stage.tsx) drives it for a signed-in VERIFIED ADULT while ADVENTURE_CLOUD_SAVE_ENABLED is on; for anyone
// else, and with the switch off, nothing here runs and the save stays on the device exactly as before.
//
// THE DEVICE STAYS FIRST. The device save (deviceStore.ts, `fel.adventure.save.v1`) is still what the game reads and writes;
// this module only copies it to and from the account:
//   - on load, syncOnLoad asks the account for its copy and plans (planSync): push the device's, pull the account's, or
//     nothing. With a record of the last time this device and the account agreed (per account, like the Studio save's
//     records: lib/nexus-studio/cloudSync.ts), whichever side changed since is the newer save and wins;
//   - a REAL CONFLICT (both changed since they last agreed, or this device never agreed with this account and the two
//     differ) goes to the FURTHEST PROGRESS (compareProgress: chapters finished, then the step reached, bosses, XP, ...);
//     an exact tie goes to the later save. Nothing is asked: a game save has one slot, and "keep both" (the Studio's way
//     out) would not be playable;
//   - NEVER LOSE A DEVICE SAVE: before the account's copy replaces a device save that differs, the device's is copied to
//     `fel.adventure.save.v1.replaced`. The account's copy is never overwritten blind either: a write names the revision it
//     was based on, and the route answers 409 when another device wrote since (cloudRoute.ts);
//   - in play, cloudUploader pushes each save the game stores (a checkpoint, every 30 s, leaving), one at a time, the latest
//     waiting. When another device got further in the meantime it stops pushing for this session and the device copy
//     stands; the next load settles it (the account's copy wins, this one is kept as above);
//   - OFFLINE works: a failed request changes nothing on the device, and the next save or the next load tries again.
// Every storage access is wrapped: a failure means "no record", never a throw.
//
// Pure apart from the injected `fetch` and storage.

import { emptyAdventureSave, type AdventureSave } from '../contracts';
import { storyProgress } from '../story/progress';
import { ADVENTURE_SAVE_KEY, deviceStorage, loadAdventureSave, storeAdventureSave, type SaveStorage } from './deviceStore';
import { saveHash } from './cloudRoute';

export const ADVENTURE_CLOUD_URL = '/api/adventure/save';
/** The device's sync records: per account tag, the revision and the content this device last agreed with the account on. */
export const ADVENTURE_CLOUD_KEY = 'fel.adventure.cloud.v1';
/** The device save the account's copy last replaced (never lose a device save). */
export const ADVENTURE_SAVE_REPLACED_KEY = 'fel.adventure.save.v1.replaced';
/** Browsers cap a keepalive request body at 64 kB (the save's cap is 48 kB). */
const KEEPALIVE_MAX = 60_000;

/** The one-line status the story's start and pause screens show while the switch is on. Not policy copy: it says where. */
export const SAVE_WHERE_LINE = { account: 'Saved to your account', device: 'Saved on this device' } as const;
export type SaveWhere = keyof typeof SAVE_WHERE_LINE;

// ── content ───────────────────────────────────────────────────────────────────────────────────────────────────────────

/** JSON with every object's keys sorted, so the same content always prints the same text. */
export function canonicalJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map((x) => canonicalJson(x === undefined ? null : x)).join(',')}]`;
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`).join(',')}}`;
  }
  return JSON.stringify(v ?? null);
}

/** The save's content, without its write time: two copies with the same progress have the same fingerprint. */
export function saveFingerprint(save: AdventureSave): string {
  const { updatedAt: _t, ...rest } = save;
  void _t;
  return saveHash(canonicalJson(rest));
}

const FRESH = saveFingerprint(emptyAdventureSave(0));
/** A save with nothing in it (a device that never played): it never wins over the account's. */
export const isFreshSave = (save: AdventureSave): boolean => saveFingerprint(save) === FRESH;

/** How far a save has got, most important first: chapters finished, the step reached in the chapter in progress, bosses
 *  beaten, Adventure XP, worlds visited, a partner chosen, battle-royale matches. */
export function progressRank(save: AdventureSave): number[] {
  const p = storyProgress(save);
  return [
    p.chaptersDone,
    p.kind === 'continue' ? p.beatNumber ?? 0 : 0,
    save.story.clearedBosses.length,
    save.player.xp,
    save.story.worldsVisited.length,
    save.partner ? 1 : 0,
    save.br.matches,
  ];
}

/** > 0 when `a` is further than `b`, < 0 when `b` is, 0 when they are level. */
export function compareProgress(a: AdventureSave, b: AdventureSave): number {
  const ra = progressRank(a), rb = progressRank(b);
  for (let i = 0; i < ra.length; i++) if (ra[i] !== rb[i]) return ra[i] - rb[i];
  return 0;
}

// ── the plan ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** What this device last agreed with the account: the account's revision and the content's fingerprint at that moment. */
export interface SyncRecord { rev: string; fingerprint: string }

/** The account's copy as GET (or a 409) sends it. */
export interface AccountCopy { save: AdventureSave | null; rev: string | null; unreadable?: string }

export type SyncPlan =
  /** Nothing on either side. */
  | { kind: 'none' }
  /** The same content on both: only the record is written. */
  | { kind: 'agree' }
  /** The device's copy goes to the account (baseRev: the account's revision it replaces; null when there is none). */
  | { kind: 'push'; baseRev: string | null; conflict: boolean }
  /** The account's copy comes to the device (the device's is kept aside first when it differs). */
  | { kind: 'pull'; conflict: boolean }
  /** The account holds a save this build cannot read (a newer version): leave both alone, play on the device. */
  | { kind: 'hold' };

/** `local` is null when the device has nothing (never played, no storage, or a corrupt save already set aside). */
export function planSync(local: AdventureSave | null, record: SyncRecord | null, account: AccountCopy): SyncPlan {
  if (account.unreadable) return { kind: 'hold' };
  if (!account.save) return local ? { kind: 'push', baseRev: account.rev, conflict: false } : { kind: 'none' };
  if (!local) return { kind: 'pull', conflict: false };
  const lf = saveFingerprint(local);
  if (lf === saveFingerprint(account.save)) return { kind: 'agree' };
  if (record) {
    const localChanged = lf !== record.fingerprint;
    const accountChanged = account.rev !== record.rev;
    if (localChanged && !accountChanged) return { kind: 'push', baseRev: account.rev, conflict: false };
    if (!localChanged && accountChanged) return { kind: 'pull', conflict: false };
  }
  // a real conflict: both changed since they last agreed, or they never agreed — the furthest progress, then the later save
  const c = compareProgress(local, account.save);
  const deviceWins = c > 0 || (c === 0 && local.updatedAt > account.save.updatedAt);
  return deviceWins ? { kind: 'push', baseRev: account.rev, conflict: true } : { kind: 'pull', conflict: true };
}

// ── the device's records ──────────────────────────────────────────────────────────────────────────────────────────────

export function readSyncRecord(storage: SaveStorage | null, account: string): SyncRecord | null {
  try {
    const x = JSON.parse(storage?.getItem(ADVENTURE_CLOUD_KEY) ?? 'null');
    const r = x && x.v === 1 && x.accounts && typeof x.accounts === 'object' ? x.accounts[account] : null;
    return r && typeof r.rev === 'string' && typeof r.fingerprint === 'string' ? { rev: r.rev, fingerprint: r.fingerprint } : null;
  } catch { return null; }
}

export function writeSyncRecord(storage: SaveStorage | null, account: string, rec: SyncRecord): void {
  if (!storage || !account) return;
  try {
    let x: { v?: unknown; accounts?: Record<string, SyncRecord> } | null = null;
    try { x = JSON.parse(storage.getItem(ADVENTURE_CLOUD_KEY) ?? 'null'); } catch { x = null; }
    const accounts = x && x.v === 1 && x.accounts && typeof x.accounts === 'object' ? x.accounts : {};
    storage.setItem(ADVENTURE_CLOUD_KEY, JSON.stringify({ v: 1, accounts: { ...accounts, [account]: rec } }));
  } catch { /* not kept: the next load plans without it (a conflict, settled by progress) */ }
}

// ── the API ───────────────────────────────────────────────────────────────────────────────────────────────────────────

/** status 0: no answer (offline, a timeout). */
export interface ApiAnswer { status: number; body: any }   // eslint-disable-line @typescript-eslint/no-explicit-any
export interface AdventureCloudApi {
  get(): Promise<ApiAnswer>;
  put(body: { baseRev: string | null; save: AdventureSave }): Promise<ApiAnswer>;
}

export function fetchCloudApi(f: typeof fetch = (...a) => fetch(...a), timeoutMs = 6_000): AdventureCloudApi {
  const call = async (init: RequestInit): Promise<ApiAnswer> => {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const t = ctl ? setTimeout(() => ctl.abort(), timeoutMs) : null;
    try {
      const r = await f(ADVENTURE_CLOUD_URL, { ...init, cache: 'no-store', credentials: 'same-origin', signal: ctl?.signal });
      let body: unknown = null;
      try { body = await r.json(); } catch { body = null; }
      return { status: r.status, body };
    } catch { return { status: 0, body: null }; } finally { if (t) clearTimeout(t); }
  };
  return {
    get: () => call({ method: 'GET' }),
    put: (b) => {
      const text = JSON.stringify(b);
      return call({ method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: text, keepalive: text.length < KEEPALIVE_MAX });
    },
  };
}

const accountOf = (body: unknown): string | null => {
  const a = (body as { account?: unknown } | null)?.account;
  return typeof a === 'string' && /^[a-z0-9]{1,32}$/.test(a) ? a : null;
};
const copyOf = (x: unknown): AccountCopy => {
  const c = (x ?? {}) as Partial<AccountCopy>;
  return { save: c.save && typeof c.save === 'object' ? c.save : null, rev: typeof c.rev === 'string' ? c.rev : null, ...(c.unreadable ? { unreadable: String(c.unreadable) } : {}) };
};

// ── on load ───────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface LoadSync {
  where: SaveWhere;
  /** What was done: a plan's kind, or why nothing could be (`offline`, `device_only`, `unavailable`). */
  did: SyncPlan['kind'] | 'offline' | 'device_only' | 'unavailable';
  account: string | null;
}

/** Bring the device save and the account's copy together before the story reads the device save. Never throws. */
export async function syncOnLoad(o: { api: AdventureCloudApi; now: number; storage?: SaveStorage | null }): Promise<LoadSync> {
  const storage = o.storage === undefined ? deviceStorage() : o.storage;
  const res = await o.api.get().catch(() => ({ status: 0, body: null }) as ApiAnswer);
  if (res.status !== 200) {
    return { where: 'device', did: res.status === 0 ? 'offline' : res.status === 403 ? 'device_only' : 'unavailable', account: null };
  }
  const account = accountOf(res.body);
  const copy = copyOf(res.body);
  const loaded = loadAdventureSave({ now: o.now, storage });
  const local = (loaded.status === 'loaded' || loaded.status === 'migrated') && !isFreshSave(loaded.save) ? loaded.save : null;
  const record = account ? readSyncRecord(storage, account) : null;
  const plan = planSync(local, record, copy);
  const done = (where: SaveWhere): LoadSync => ({ where, did: plan.kind, account });

  if (plan.kind === 'none') return done('account');
  if (plan.kind === 'hold') return done('device');
  if (plan.kind === 'agree') {
    if (account && copy.rev) writeSyncRecord(storage, account, { rev: copy.rev, fingerprint: saveFingerprint(local!) });
    return done('account');
  }
  if (plan.kind === 'push') {
    const r = await o.api.put({ baseRev: plan.baseRev, save: local! }).catch(() => ({ status: 0, body: null }) as ApiAnswer);
    const acc = accountOf(r.body) ?? account;
    if (r.status === 200 && acc && typeof r.body?.rev === 'string') {
      writeSyncRecord(storage, acc, { rev: r.body.rev, fingerprint: saveFingerprint(local!) });
      return done('account');
    }
    return done('device');   // another device wrote in between, or no answer: the device copy stands; the next save tries again
  }
  // pull: the device's copy is set aside first when it differs, so nothing is lost
  if (local) {
    try { storage?.setItem(ADVENTURE_SAVE_REPLACED_KEY, storage.getItem(ADVENTURE_SAVE_KEY) ?? JSON.stringify(local)); } catch { return done('device'); }
  }
  const stored = storeAdventureSave(copy.save!, { now: o.now, policy: { device: true, server: false, reason: 'adult' }, storage });
  if (stored.status !== 'stored' || !stored.save) return done('device');
  if (account && copy.rev) writeSyncRecord(storage, account, { rev: copy.rev, fingerprint: saveFingerprint(stored.save) });
  return done('account');
}

// ── in play ───────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The uploader the story's device store calls (deviceStore storeAdventureSave `remote`, only for a policy that allows the
 * server): one push at a time, the latest save waiting behind it; a save with nothing new since the last agreement is not
 * sent. Never throws.
 */
export function cloudUploader(o: {
  api: AdventureCloudApi; account?: string | null; storage?: SaveStorage | null; onStatus?: (where: SaveWhere) => void;
}): (doc: AdventureSave) => Promise<void> {
  const storage = o.storage === undefined ? deviceStorage() : o.storage;
  let account = o.account ?? null;
  let held = false;
  let inFlight: Promise<void> | null = null;
  let pending: AdventureSave | null = null;
  const status = (w: SaveWhere) => { try { o.onStatus?.(w); } catch { /* the page's own */ } };

  const run = async (doc: AdventureSave): Promise<void> => {
    if (held) { status('device'); return; }
    const fingerprint = saveFingerprint(doc);
    const rec = account ? readSyncRecord(storage, account) : null;
    if (rec && rec.fingerprint === fingerprint) { status('account'); return; }
    const put = (baseRev: string | null) => o.api.put({ baseRev, save: doc }).catch(() => ({ status: 0, body: null }) as ApiAnswer);
    let r = await put(rec?.rev ?? null);
    if (r.status === 409) {
      account = accountOf(r.body) ?? account;
      const cur = copyOf(r.body?.current);
      // the account holds what this build cannot read, or another device got further: stop for this session; the device
      // copy stands, and the next load settles it (furthest progress wins; this copy is kept aside if it loses)
      if (cur.unreadable || (cur.save && compareProgress(doc, cur.save) < 0)) { held = true; status('device'); return; }
      r = await put(cur.rev);
    }
    if (r.status === 200 && typeof r.body?.rev === 'string') {
      account = accountOf(r.body) ?? account;
      if (account) writeSyncRecord(storage, account, { rev: r.body.rev, fingerprint });
      status('account');
      return;
    }
    status('device');
  };

  const push = (doc: AdventureSave): Promise<void> => {
    if (inFlight) { pending = doc; return inFlight; }
    inFlight = run(doc).catch(() => status('device')).finally(() => {
      inFlight = null;
      const next = pending;
      pending = null;
      if (next) void push(next);
    });
    return inFlight;
  };
  return push;
}
