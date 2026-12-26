// fel-netd — the socket shell (2026-09-12).
//
// Deliberately thin: every rule that decides a match lives in room.ts and is unit-tested without
// opening a port. This file moves bytes and owns the clock.
//
// Cloud Run holds WebSockets (it is not Cloud Functions), which is the whole reason a real
// authoritative server is possible here at all while the app itself stays on Firebase Hosting.
import { createServer } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { acceptParty, partyHealth, sweepParties } from './partyServer.js';   // Node ESM resolves real paths: the extension is required at runtime
import { acceptQuick, quickHealth, sweepQuick, type QuickSocket } from './quickServer.js';   // lane/hoops-online: pickup games (/match), additive
// netd-redeploy (2026-12-26): the match room's shell moved to roomServer.ts (per-room socket lists, input to the host only, the
// limits, the seat ticket); its rules are relay.ts. This file only listens, counts sockets and routes a new one by its path.
import { RoomServer, type RoomSocket } from './roomServer.js';
import { MAX_PAYLOAD_BYTES, busyFrame, limitsFromEnv } from './relay.js';

const PORT = Number(process.env.PORT ?? 8080);
const TICK_MS = 1000 / 30;
const REAP_EVERY_MS = 2000;

const roomServer = new RoomServer({
  now: () => Date.now(),
  tickMs: TICK_MS,
  /** five-on-five slice 1: 5-on-5's ten-peer room exists only on a netd started with NETD_FIVE_ON=1 (the owner's switch; unset = six everywhere). */
  fiveOn: () => process.env.NETD_FIVE_ON === '1',
  secret: () => process.env.PARTY_TICKET_SECRET || undefined,
  limits: () => limitsFromEnv(process.env),
});

const http = createServer((req, res) => {
  // Cloud Run health check; also handy for "is netd up" from the app
  // PARTY-CHAT (2026-10-13): `features` names what this build speaks; the app's party checks it on its socket instead
  // netd-redeploy: `room` says what the match rooms speak and how the door and the limits are set; `sockets` counts every kind
  if (req.url === '/healthz') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ok: true, ...roomServer.health(), sockets: wss.clients.size, ...partyHealth(), quick: quickHealth() })); return; }
  res.writeHead(404); res.end();
});

// maxPayload: a frame bigger than this closes its socket (1009) before it is read into memory; `ws` would otherwise take 100 MiB
const wss = new WebSocketServer({ server: http, maxPayload: MAX_PAYLOAD_BYTES });

wss.on('connection', (ws, req) => {
  const url = new URL(req.url ?? '/', 'http://x');
  // THE CONNECTION LIMIT (relay.ts DEFAULT_MAX_SOCKETS): past it a new socket is told "busy" in its own path's words and closed,
  // so the page says so instead of hanging on a queued request (Cloud Run holds at most `--concurrency` open sockets an instance)
  const busy = busyFrame(url.pathname, wss.clients.size, limitsFromEnv(process.env));
  if (busy) { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(busy)); ws.close(1013, 'busy'); return; }
  // PARTY-CHAT (2026-10-13): the PSN-style party lives on its own path (partyServer.ts). ADDITIVE: a match room is
  // still `/?room=&peer=&mode=`, unchanged. An OLD netd answers `/party` with "room and peer required" and closes —
  // which is exactly how the app tells it needs a server update.
  if (url.pathname === '/party') { acceptParty(ws); return; }
  // lane/hoops-online (2026-12-08): PICKUP GAMES on their own path (quickServer.ts), ADDITIVE like the party's: an older netd answers
  // `/match` with "room and peer required", which the app reads as "pickup games need a server update"
  if (url.pathname === '/match') { acceptQuick(ws as unknown as QuickSocket); return; }
  roomServer.accept(ws as unknown as RoomSocket, {
    room: url.searchParams.get('room'), peer: url.searchParams.get('peer'), mode: url.searchParams.get('mode'), st: url.searchParams.get('st'),
  });
});

setInterval(() => {
  const now = Date.now();
  roomServer.sweep(now);
  sweepParties(now);
  sweepQuick(now);   // lane/hoops-online: the bots fill a pickup game whose first player has waited long enough
}, REAP_EVERY_MS);

http.listen(PORT, () => console.log(`[fel-netd] listening on ${PORT}`));
