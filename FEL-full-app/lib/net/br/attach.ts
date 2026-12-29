// lane/br-online: the battle royale's socket, for the page and for the rigs. `/play/adventure-br?net=<room>&peer=<seat>` (what the party's
// "Start together" and the pickup queue open) → netd's match room → BrOnline (online.ts). Null: an offline match, exactly as before.
import { netplayRoom } from '../attach';
import { NetdTransport, type NetStatus } from '../NetdTransport';
import { NetSession } from '../NetSession';
import { BrOnline, seatOf, type BrOnlineOptions } from './online';
import { netBrOnline } from './knobs';

/** The server feature the online battle royale needs (server/netd/src/partyRules.ts ROOM_FEATURES). */
export const BR_SERVER_FEATURE = 'br1';
/** Not one answer from the server in this long: say so (it keeps trying). [new number] */
export const UNREACHABLE_MS = 8000;
/** "duplicate" for longer than a reconnect takes netd to let go of the old socket (its reaper: 10 s): the match is open in another tab. */
export const DUPLICATE_MS = 13_000;

export type BrLinkState = 'connecting' | 'open' | 'lost' | 'unreachable' | 'server_old' | 'full' | 'duplicate' | 'page_old' | 'bad_seat';
/** These end the attempt: nothing the page does will change them. */
export const BR_DEAD: ReadonlySet<BrLinkState> = new Set<BrLinkState>(['server_old', 'full', 'duplicate', 'page_old', 'bad_seat']);

/** What the page says about each, in a player's words ('' = nothing to say). */
export function brLinkLine(s: BrLinkState): string {
  switch (s) {
    case 'connecting': return 'Connecting…';
    case 'lost': return 'Lost the game server. Reconnecting…';
    case 'unreachable': return "Can't reach the game server right now. Still trying…";
    case 'server_old': return 'The battle royale with friends needs a server update. You can still play it against bots.';
    case 'full': return 'This match is full. It holds six people.';
    case 'duplicate': return 'You are already in this match in another tab.';
    case 'page_old': return 'This page is from another version of the game. Reload it, and ask your friends to reload too.';
    case 'bad_seat': return 'This link has no seat in it. Start the match from the party instead.';
    default: return '';
  }
}

export interface BrLink {
  readonly online: BrOnline;
  readonly room: string;
  state(): BrLinkState;
  rttMs(): number | null;
  dispose(): void;
}

export interface BrConnectOptions extends Omit<BrOnlineOptions, 'session'> { url: string; peer: string; onStatus?: (s: NetStatus) => void }

/** Join a room and hold it. */
export function connectBr(o: BrConnectOptions): BrLink {
  const now = o.now ?? (() => Date.now()), born = now();
  let link: BrLinkState = seatOf(o.peer) < 0 && !/^w/.test(o.peer) ? 'bad_seat' : 'connecting';
  let opened = false, dupSince: number | null = null, online: BrOnline | null = null;
  const end = (s: BrLinkState): void => { link = s; transport.close(); };
  const transport: NetdTransport = new NetdTransport({
    url: o.url, roomId: o.room, peerId: o.peer, mode: 'adventure_br',
    onStatus: (s) => {
      o.onStatus?.(s);
      if (BR_DEAD.has(link)) return;
      if (s.kind === 'open') {
        if (!s.features?.includes(BR_SERVER_FEATURE)) { end('server_old'); return; }
        opened = true; dupSince = null; link = 'open';
        online?.opened(s.peers);
      } else if (s.kind === 'peer_join') online?.peerJoined(s.peer);
      else if (s.kind === 'peer_leave') online?.peerLeft(s.peer);
      else if (s.kind === 'rtt') online?.alive();
      else if (s.kind === 'closed') { online?.closed(); if (link === 'open') link = 'lost'; }
      else if (s.kind === 'refused') link = 'full';
      else if (s.kind === 'error' && s.reason === 'duplicate') { dupSince ??= now(); if (now() - dupSince > DUPLICATE_MS) end('duplicate'); }
    },
  });
  if (link === 'bad_seat') transport.close();
  online = new BrOnline({ ...o, session: new NetSession({ transport, selfId: o.peer, isAuthority: false, now }) });
  const handle = online;
  return {
    online: handle, room: o.room,
    state: () => {
      if (link === 'open' && handle.outdated && !handle.running) return 'page_old';
      if (link === 'connecting' && !opened && dupSince === null && now() - born > UNREACHABLE_MS) return 'unreachable';
      return link;
    },
    rttMs: () => transport.rttMs,
    dispose: () => { handle.dispose(); transport.close(); },
  };
}

/** The room in the page's address, or null: offline (no `?net=`, the switch at 0, or no server configured for this site). */
export function brRoomFromUrl(search: string): { room: string; peer: string; party: boolean; quick: boolean; expected: number } | null {
  if (!netBrOnline()) return null;
  const room = netplayRoom(search);
  if (!room) return null;
  const q = new URLSearchParams(search);
  const n = Number(q.get('n'));
  return { room, peer: q.get('peer') ?? '', party: q.get('party') === '1', quick: q.get('qm') === '1', expected: Number.isInteger(n) && n >= 1 && n <= 6 ? n : 0 };
}
