// fel-netd — the pickup games' socket shell (lane/hoops-online, 2026-12-08). Moves bytes for quick.ts and owns the clock.
//
//   client → wss://netd/match       (an older netd answers {t:'error', reason:'room and peer required'} and closes: "needs an update")
//   client → {t:'q_hello', v:1, mode:'onevone' | 'threevthree', ticket}
//   server → {t:'q_wait', mode, waiting, fillInMs}   (on join, then every tick while waiting)
//          | {t:'q_match', mode, path, room, seat, bots}   then closes (room '' and seat null: play the bots on your own page)
//          | {t:'q_refused', reason: 'adults_only' | 'bad_hello' | 'bad_mode' | 'busy' | 'replaced'}   then closes
// The ticket is the party's (ticket.ts): verified adults only. Nothing is logged or kept past the match.
import { randomBytes } from 'node:crypto';
import { QuickQueue, QUICK_FEATURES } from './quick.js';
import { verifyTicket, signSeat, SEAT_TTL_MS } from './ticket.js';

/** The part of a `ws` socket this needs (structural: the file type-checks in the app's tsc, which has no `ws`). */
export interface QuickSocket {
  readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  on(event: 'message', fn: (raw: unknown) => void): unknown;
  on(event: 'close' | 'error', fn: () => void): unknown;
}
const OPEN = 1;   // WebSocket.OPEN
type WebSocket = QuickSocket;
const HELLO_TIMEOUT_MS = 5000;
/** five-on-five slice 1: the owner's switch (unset: 5-on-5 is `bad_mode`, as on every build before it). */
const queue = new QuickQueue(() => process.env.NETD_FIVE_ON === '1');
const sockets = new Map<string, { ws: WebSocket; mode: string }>();
const rand = (): string => randomBytes(6).toString('base64url');
const send = (ws: WebSocket | undefined, msg: unknown): void => { if (ws && ws.readyState === OPEN) ws.send(JSON.stringify(msg)); };

export function quickHealth(): { waiting: number; features: string[] } {
  return { waiting: queue.size(), features: [...QUICK_FEATURES] };
}

export function acceptQuick(ws: WebSocket): void {
  let id: string | null = null;
  const helloTimer = setTimeout(() => { if (!id) ws.close(1008, 'hello'); }, HELLO_TIMEOUT_MS);
  const refuse = (reason: string) => { send(ws, { t: 'q_refused', reason }); ws.close(1000, 'refused'); };
  ws.on('message', (raw) => {
    if (id) return;   // one hello per socket; the queue talks from here on
    const text = String(raw);
    if (text.length > 4096) return;
    let msg: Record<string, unknown>;
    try { msg = JSON.parse(text); } catch { return; }
    if (!msg || msg.t !== 'q_hello') return;
    clearTimeout(helloTimer);
    if (msg.v !== 1) { refuse('bad_hello'); return; }
    const mode = typeof msg.mode === 'string' ? msg.mode : '';
    if (!queue.rule(mode)) { refuse('bad_mode'); return; }
    const now = Date.now();
    const claims = verifyTicket(msg.ticket, process.env.PARTY_TICKET_SECRET || undefined, now);
    if (!claims || !claims.adult) { refuse('adults_only'); return; }   // teens, guests and unknown ages play friends in a party
    const me = `q${rand()}`;
    const res = queue.join({ id: me, pub: claims.pub, mode, at: now });
    if (res === 'full') { refuse('busy'); return; }
    if (res === 'bad_mode') { refuse('bad_mode'); return; }
    if (res) { const old = sockets.get(res)?.ws; sockets.delete(res); if (old) { send(old, { t: 'q_refused', reason: 'replaced' }); old.close(1000, 'replaced'); } }
    id = me;
    sockets.set(me, { ws, mode });
    sweepQuick(now);
  });
  const goodbye = () => { clearTimeout(helloTimer); if (id) { queue.leave(id); sockets.delete(id); } };
  ws.on('close', goodbye);
  ws.on('error', goodbye);
}

/** Start every match that is ready; tell everyone still waiting how it stands. Called on every join and from index.ts's clock. */
export function sweepQuick(now: number): void {
  for (const m of queue.tick(now, rand)) {
    for (const s of m.seats) {
      const ws = sockets.get(s.id)?.ws;
      sockets.delete(s.id);
      // netd-redeploy (signed seats): the seat's ticket rides beside it (`st`) when this netd has the secret; an older page ignores it
      const secret = process.env.PARTY_TICKET_SECRET || undefined;
      const st = secret && m.room && s.seat ? signSeat(m.room, s.seat, now + SEAT_TTL_MS, secret) : null;
      send(ws, { t: 'q_match', mode: m.mode, path: m.path, room: m.room, seat: s.seat, bots: m.bots, ...(st ? { st } : {}) });
      ws?.close(1000, 'matched');
    }
  }
  for (const mode of queue.modes()) {
    const waiting = queue.size(mode);
    if (!waiting) continue;
    const fillInMs = queue.fillInMs(mode, now);
    for (const [, w] of sockets) if (w.mode === mode) send(w.ws, { t: 'q_wait', mode, waiting, fillInMs });
  }
}
