// lib/coach-store/call/linkSignaller.ts — (2026-12-29) the live link's signals over the booked call's OWN signal route.
//
// lib/coach/live/link.ts LiveLink talks to a Signaller. The 1-to-1 live session's one polls /api/coach/live/signal;
// a booked call already has a route of its own (/api/coach-store/call/<bookingId>/signal) with the booking's door on
// it. This is a Signaller over that route as it stands: NO server change, no new route, no schema change.
//
//   send    POST { kind, payload: <the message as JSON>, epoch: 0 }   (the body the booked call room posts today)
//   read    GET ?after=<last id> → { signals: [{ id, fromRole, kind, payload, epoch }] }
//           The route returns BOTH people's rows, so a row from my own role is skipped: the link must never be handed
//           its own offer. The server writes fromRole from the signed-in user; the page cannot choose it.
//   start   a starting page reads to the end of what is waiting and drops it (the route gives 50 rows a read).
//   pace    the link asks for 250 ms while connecting and 2 s once direct. This route was built for the call room's
//           pace and that is kept as the floor: 1 s while connecting, 5 s once connected, 10 s while the tab is hidden
//           (the same three numbers as room.tsx). So this flow asks the server no more often than today's does.
//
// The route's limits stand (lib/coach-store/constants.ts): a message over SIGNAL_MAX_BYTES is not sent, and once a
// booking holds SIGNAL_MAX_ROWS unexpired rows the server answers 429 and `send` says false.
//
// No recorder here or anywhere in the call (./no-recording.scan.test.ts).
import type { Signaller } from '@/lib/coach/live/link';

/** The booked call room's own polling pace (components/coach-store/call/room.tsx), kept as this flow's floor. */
export const CALL_POLL_CONNECTING_MS = 1000;
export const CALL_POLL_CONNECTED_MS = 5000;
export const CALL_POLL_HIDDEN_MS = 10_000;
/** The same limit the route applies (SIGNAL_MAX_BYTES), checked here so an oversize message is never posted. */
export const CALL_SIGNAL_MAX_BYTES = 16 * 1024;
/** Reads at start, at most: 50 rows each, so 400 rows (the route's cap) is 8 reads; 12 leaves room. */
const BACKLOG_READS_MAX = 12;
const PAGE_ROWS = 50;

type Fetch = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) => Promise<{ ok: boolean; json(): Promise<unknown> }>;

export interface CallSignallerDeps {
  fetch?: Fetch;
  /** Is the tab hidden? (document.hidden) */
  hidden?: () => boolean;
}

export class CallLinkSignaller implements Signaller {
  private after = 0;
  private stopped = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private pollMs = CALL_POLL_CONNECTING_MS;
  private readonly url: string;
  private readonly fetch: Fetch;
  private readonly hidden: () => boolean;

  constructor(bookingId: string, private readonly role: 'coach' | 'client', deps: CallSignallerDeps = {}) {
    this.url = `/api/coach-store/call/${encodeURIComponent(bookingId)}/signal`;
    this.fetch = deps.fetch ?? ((u, i) => fetch(u, i));
    this.hidden = deps.hidden ?? (() => typeof document !== 'undefined' && document.hidden);
  }

  async send(data: Record<string, unknown>): Promise<boolean> {
    const kind = typeof data.kind === 'string' ? data.kind : '';
    const payload = JSON.stringify(data);
    if (!kind || byteLength(payload) > CALL_SIGNAL_MAX_BYTES) return false;
    try {
      const r = await this.fetch(this.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind, payload, epoch: 0 }) });
      return r.ok;
    } catch { return false; }
  }

  /** One read: the other person's new messages, and how many rows came (to know whether more are waiting). */
  private async read(): Promise<{ msgs: Record<string, unknown>[]; rows: number }> {
    try {
      const r = await this.fetch(`${this.url}?after=${this.after}`);
      if (!r.ok) return { msgs: [], rows: 0 };
      const j = (await r.json()) as { signals?: { id?: unknown; fromRole?: unknown; payload?: unknown }[] } | null;
      const rows = Array.isArray(j?.signals) ? j!.signals! : [];
      const msgs: Record<string, unknown>[] = [];
      for (const row of rows) {
        if (typeof row.id !== 'number' || row.id <= this.after) continue;
        this.after = row.id;
        if (row.fromRole === this.role || typeof row.payload !== 'string') continue;   // my own, or not a message
        try {
          const d = JSON.parse(row.payload) as unknown;
          if (d && typeof d === 'object' && !Array.isArray(d)) msgs.push(d as Record<string, unknown>);
        } catch { /* a row that is not JSON is not ours */ }
      }
      return { msgs, rows: rows.length };
    } catch { return { msgs: [], rows: 0 }; }
  }

  async start(onMessage: (d: Record<string, unknown>) => void): Promise<void> {
    // what is waiting is from before this page: read to the end of it and drop it
    for (let i = 0; i < BACKLOG_READS_MAX; i++) { if ((await this.read()).rows < PAGE_ROWS) break; }
    const tick = async (): Promise<void> => {
      if (this.stopped) return;
      for (const d of (await this.read()).msgs) { if (this.stopped) return; onMessage(d); }
      if (!this.stopped) this.timer = setTimeout(() => { void tick(); }, this.wait());
    };
    if (!this.stopped) this.timer = setTimeout(() => { void tick(); }, this.wait());
  }

  /** The link's wish, held to this route's floor: connecting 1 s, connected 5 s. */
  setPollMs(ms: number): void { this.pollMs = ms >= 1000 ? Math.max(ms, CALL_POLL_CONNECTED_MS) : CALL_POLL_CONNECTING_MS; }
  /** The wait before the next read. */
  wait(): number { return this.hidden() ? CALL_POLL_HIDDEN_MS : this.pollMs; }
  stop(): void { this.stopped = true; if (this.timer) clearTimeout(this.timer); this.timer = null; }
}

function byteLength(s: string): number {
  return typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(s).length : s.length * 3;
}
