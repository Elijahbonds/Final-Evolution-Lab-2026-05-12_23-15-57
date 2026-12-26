// fel-netd — the socket shell (2026-09-12).
//
// Deliberately thin: every rule that decides a match lives in room.ts and is unit-tested without
// opening a port. This file moves bytes and owns the clock.
//
// Cloud Run holds WebSockets (it is not Cloud Functions), which is the whole reason a real
// authoritative server is possible here at all while the app itself stays on Firebase Hosting.
import { createServer } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import {
  createRoom, join, leave, touch, reap, isCollectable, tickAt, ackMap, type Room,
} from './room.js';   // Node ESM resolves real paths: the extension is required at runtime
import { acceptParty, partyHealth, sweepParties } from './partyServer.js';
import { ROOM_FEATURES, FIVE_FEATURE } from './partyRules.js';   // lane/br-online: what a match room speaks, additive
import { acceptQuick, quickHealth, sweepQuick, type QuickSocket } from './quickServer.js';   // lane/hoops-online: pickup games (/match), additive

const PORT = Number(process.env.PORT ?? 8080);
const TICK_MS = 1000 / 30;
const REAP_EVERY_MS = 2000;
/** five-on-five slice 1: 5-on-5's ten-peer room exists only on a netd started with NETD_FIVE_ON=1 (the owner's switch; unset = six everywhere). */
const fiveOn = (): boolean => process.env.NETD_FIVE_ON === '1';

const rooms = new Map<string, Room>();
const sockets = new Map<WebSocket, { roomId: string; peerId: string }>();

const send = (ws: WebSocket, msg: unknown) => {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
};

function broadcast(room: Room, msg: unknown, except?: WebSocket): void {
  for (const [ws, who] of sockets) {
    if (who.roomId !== room.id || ws === except) continue;
    send(ws, msg);
  }
}

/** lane/br-online: a battle royale frame, to its addressee or to everyone else in the room. */
function relayBr(room: Room, msg: Record<string, unknown>, except: WebSocket): void {
  if (typeof msg.to !== 'string') { broadcast(room, msg, except); return; }
  for (const [ws, who] of sockets) if (who.roomId === room.id && who.peerId === msg.to && ws !== except) send(ws, msg);
}

const http = createServer((req, res) => {
  // Cloud Run health check; also handy for "is netd up" from the app
  // PARTY-CHAT (2026-10-13): `features` names what this build speaks; the app's party checks it on its socket instead
  if (req.url === '/healthz') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ok: true, rooms: rooms.size, peers: sockets.size, ...partyHealth(), quick: quickHealth() })); return; }
  res.writeHead(404); res.end();
});

const wss = new WebSocketServer({ server: http });

wss.on('connection', (ws, req) => {
  const url = new URL(req.url ?? '/', 'http://x');
  // PARTY-CHAT (2026-10-13): the PSN-style party lives on its own path (partyServer.ts). ADDITIVE: a match room is
  // still `/?room=&peer=&mode=`, unchanged. An OLD netd answers `/party` with "room and peer required" and closes —
  // which is exactly how the app tells it needs a server update.
  if (url.pathname === '/party') { acceptParty(ws); return; }
  // lane/hoops-online (2026-12-08): PICKUP GAMES on their own path (quickServer.ts), ADDITIVE like the party's: an older netd answers
  // `/match` with "room and peer required", which the app reads as "pickup games need a server update"
  if (url.pathname === '/match') { acceptQuick(ws as unknown as QuickSocket); return; }
  const roomId = url.searchParams.get('room');
  const peerId = url.searchParams.get('peer');
  const mode = url.searchParams.get('mode') ?? 'unknown';
  if (!roomId || !peerId) { send(ws, { t: 'error', reason: 'room and peer required' }); ws.close(); return; }

  const now = Date.now();
  let room = rooms.get(roomId);
  if (!room) { room = createRoom(roomId, mode, now, fiveOn()); rooms.set(roomId, room); }

  const res = join(room, peerId, now);
  if (!res.ok) { send(ws, { t: 'error', reason: res.reason }); ws.close(); return; }
  sockets.set(ws, { roomId, peerId });

  send(ws, {
    t: 'welcome', peerId, roomId, mode: room.mode,
    authority: room.authority, isAuthority: res.isAuthority,
    tick: tickAt(room, now, TICK_MS), serverTime: now,
    peers: [...room.peers.keys()],
    features: fiveOn() ? [...ROOM_FEATURES, FIVE_FEATURE] : [...ROOM_FEATURES],
  });
  broadcast(room, { t: 'peer_join', peer: peerId, authority: room.authority }, ws);

  ws.on('message', (raw) => {
    const who = sockets.get(ws);
    if (!who) return;
    const r = rooms.get(who.roomId);
    if (!r) return;
    let msg: Record<string, unknown>;
    try { msg = JSON.parse(String(raw)); } catch { return; }   // a malformed frame is dropped, never fatal
    touch(r, who.peerId, Date.now(), typeof msg.tick === 'number' ? msg.tick : undefined);
    if (msg.t === 'ping') { send(ws, { t: 'pong', sent: msg.sent, serverTime: Date.now() }); return; }
    // lane/br-online (br1): the battle royale's frames. One addressed to a peer goes to that peer alone (a page's buttons are for the page
    // that runs the match, not for the other four), and none carries the ack map: at 30 frames a second it is a fifth of the bytes.
    if (msg.t === 'br') { relayBr(r, { ...msg, from: who.peerId, serverTime: Date.now() }, ws); return; }
    // relay: stamp the sender server-side so a client cannot forge who it is
    broadcast(r, { ...msg, from: who.peerId, serverTime: Date.now(), ack: ackMap(r) }, ws);
  });

  const goodbye = () => {
    const who = sockets.get(ws);
    sockets.delete(ws);
    if (!who) return;
    const r = rooms.get(who.roomId);
    if (!r) return;
    const out = leave(r, who.peerId, Date.now());
    broadcast(r, { t: 'peer_leave', peer: who.peerId, authority: out.newAuthority, authorityChanged: out.changed });
  };
  ws.on('close', goodbye);
  ws.on('error', goodbye);
});

setInterval(() => {
  const now = Date.now();
  for (const room of [...rooms.values()]) {
    const { dropped, authorityChanged } = reap(room, now);
    for (const id of dropped) broadcast(room, { t: 'peer_leave', peer: id, authority: room.authority, authorityChanged, reason: 'timeout' });
    if (isCollectable(room, now)) rooms.delete(room.id);
  }
  sweepParties(now);
  sweepQuick(now);   // lane/hoops-online: the bots fill a pickup game whose first player has waited long enough
}, REAP_EVERY_MS);

http.listen(PORT, () => console.log(`[fel-netd] listening on ${PORT}`));
