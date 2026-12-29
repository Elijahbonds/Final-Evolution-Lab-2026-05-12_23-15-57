// PICKUP GAMES — the client of netd's quick-match queue (lane/hoops-online, 2026-12-08). See server/netd/src/quick.ts for the rules.
//
//   find('onevone') → wss://netd/match, q_hello with the party ticket (/api/party/ticket: verified adults only)
//                   → q_wait (how many are waiting, when the bots fill) … → q_match: the match room and this player's seat
//   the page then goes to `/play/<mode>?net=<room>&peer=<seat>&qm=1` — the shared game every `?net=` page already plays — or, alone
//   when the bots filled, to `/play/<mode>?qm=solo` (a normal game against the AI on this page).
// An older netd has no /match: it answers "room and peer required", which reads here as `outdated` ("needs a server update").
//
// Switched by `net.quickMatch` (0 = today: no pickup button anywhere). Ships OFF (assumption: public matchmaking between verified
// adults is what the owner wants for hoops; flagged — the city rule for made games is friends only).
import { feel } from '../feel-panel/feel';

export const NET_QUICK_MATCH = 0;
export const netQuickMatch = (): boolean => feel('net.quickMatch', NET_QUICK_MATCH) >= 0.5;

/** wss://host/match from NEXT_PUBLIC_NETD_URL (http(s) mapped to ws(s)), or null when unset/invalid. */
export function quickSocketUrl(raw: string | undefined = process.env.NEXT_PUBLIC_NETD_URL): string | null {
  if (!raw || !raw.trim()) return null;
  try {
    const u = new URL(raw.trim());
    if (u.protocol === 'http:') u.protocol = 'ws:';
    else if (u.protocol === 'https:') u.protocol = 'wss:';
    if (u.protocol !== 'ws:' && u.protocol !== 'wss:') return null;
    u.pathname = '/match'; u.search = ''; u.hash = '';
    return u.toString();
  } catch { return null; }
}

export interface QuickFound { mode: string; path: string; room: string; seat: string | null; bots: number;
  /** netd-redeploy (signed seats): the seat's ticket, from a server that signs them. */
  st?: string }
export type QuickStatus =
  | { kind: 'idle' }
  | { kind: 'connecting' }
  | { kind: 'waiting'; waiting: number; fillInMs: number | null }
  | { kind: 'matched'; match: QuickFound }
  | { kind: 'refused'; reason: string }
  | { kind: 'outdated' }
  | { kind: 'error' };

/** Where a found game is played. */
export function quickHref(m: QuickFound): string {
  if (!m.room || !m.seat) return `${m.path}?qm=solo`;
  // lane/br-online: the battle royale's page waits for everyone the queue seated (six seats, the bots' among them)
  return `${m.path}?${new URLSearchParams({ net: m.room, peer: m.seat, qm: '1', ...(m.mode === 'adventure_br' ? { n: String(6 - m.bots) } : {}), ...(m.st ? { st: m.st } : {}) }).toString()}`;
}

/** A refusal in the player's words. */
export function quickRefusalLine(reason: string): string {
  if (reason === 'adults_only') return 'Pickup games are for verified adults. Play friends in a party instead.';
  if (reason === 'busy') return 'Pickup games are full right now. Try again in a minute.';
  if (reason === 'replaced') return 'You started a search somewhere else.';
  return 'Could not join a pickup game.';
}

export interface QuickIo {
  socket(url: string): WebSocket;
  ticket(): Promise<string | null>;
}
const browserIo = (): QuickIo => ({
  socket: (url) => new WebSocket(url),
  ticket: async () => {
    try {
      const r = await fetch('/api/party/ticket', { cache: 'no-store' });
      if (!r.ok) return null;
      const j = await r.json() as { ticket?: unknown };
      return typeof j.ticket === 'string' ? j.ticket : null;
    } catch { return null; }
  },
});

/** One search for a pickup game. `onStatus` fires on every change; `cancel()` leaves the queue. */
export class QuickMatchClient {
  status: QuickStatus = { kind: 'idle' };
  private ws: WebSocket | null = null;
  constructor(private onStatus: (s: QuickStatus) => void, private io: QuickIo = browserIo(), private url: string | null = quickSocketUrl()) {}

  private set(s: QuickStatus): void { this.status = s; this.onStatus(s); }

  async find(mode: 'onevone' | 'threevthree' | 'adventure_br'): Promise<void> {
    if (!this.url) { this.set({ kind: 'error' }); return; }
    this.cancel();
    this.set({ kind: 'connecting' });
    const ticket = await this.io.ticket();
    if (this.status.kind !== 'connecting') return;   // cancelled while the ticket came
    const ws = this.io.socket(this.url);
    this.ws = ws;
    let first = true;
    ws.onopen = () => ws.send(JSON.stringify({ t: 'q_hello', v: 1, mode, ticket }));
    ws.onmessage = (ev) => {
      let f: Record<string, unknown>;
      try { f = JSON.parse(String(ev.data)); } catch { return; }
      const wasFirst = first; first = false;
      if (wasFirst && (f.t === 'error' || f.t === 'welcome')) { this.drop(); this.set({ kind: 'outdated' }); return; }
      if (f.t === 'q_wait') this.set({ kind: 'waiting', waiting: Number(f.waiting) || 1, fillInMs: typeof f.fillInMs === 'number' ? f.fillInMs : null });
      else if (f.t === 'q_refused') { this.drop(); this.set({ kind: 'refused', reason: String(f.reason ?? '') }); }
      else if (f.t === 'q_match') {
        this.drop();
        this.set({ kind: 'matched', match: { mode: String(f.mode), path: String(f.path), room: typeof f.room === 'string' ? f.room : '', seat: typeof f.seat === 'string' ? f.seat : null, bots: Number(f.bots) || 0, ...(typeof f.st === 'string' && f.st.length <= 1024 ? { st: f.st } : {}) } });
      }
    };
    ws.onclose = () => { if (this.ws === ws) { this.ws = null; if (this.status.kind === 'connecting' || this.status.kind === 'waiting') this.set({ kind: 'error' }); } };
    ws.onerror = () => { /* onclose follows */ };
  }

  private drop(): void { const ws = this.ws; this.ws = null; if (ws) { ws.onclose = null; try { ws.close(); } catch { /* closing */ } } }

  cancel(): void { this.drop(); if (this.status.kind !== 'idle') this.set({ kind: 'idle' }); }
}
