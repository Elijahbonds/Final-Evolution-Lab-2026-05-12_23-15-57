// fel-netd — "Together" (lane/city-c10): the party's city presence, its Watch seat and its made-game room, as pure state on the
// party (party.ts calls handleTogether for the three new message types; an older netd answers them `p_error unknown_message`, which
// the app reads as "no presence here" and stays solo, quietly). Rules: togetherRules.ts. Tested without a socket in the app's suite
// (tests/city-presence/netd-together.test.ts) and on real sockets in server/netd/test/together.socket.test.ts.
//
// THE ROOM KIND. The city room is the party itself: its members who said they are in /play/city. No new room, no stranger, no
// public list (decision 22, "your party only walks your city"): the same members, blocks, ticket-derived age rules and rate buckets
// as the party's chat. Nothing is recorded: a position is relayed and forgotten.

import { ONLINE_MODES } from './partyRules.js';
import { cleanMadeRef, cleanPlace, MADE_MAX, WATCH_MAX_MS } from './togetherRules.js';
import type { Effects, Member, Party } from './party.js';
import type { RateKind } from './partyRules.js';

/** A made game's room for the party (§4e Stage B): every peer loads `def` at `ver` and joins netd match room `room`. */
export interface MadeRoom {
  id: string;
  def: string;
  ver: number;
  room: string;
  /** In join order: the first is the host's seat (`h…`, netd's first-in authority), then `net1`… */
  players: Array<{ peer: string; seat: string }>;
}

/** What party.ts lends (its own helpers, so the rules are the party's exactly). */
export interface TogetherHelpers {
  limited(m: Member, kind: RateKind, now: number): boolean;
  /** Admitted, connected members who have not blocked `from` (nor been blocked by them), filtered. */
  audience(p: Party, from: Member, filter?: (m: Member) => boolean): string[];
  live(p: Party): Member[];
}

const none = (): Effects => ({ out: [], close: [] });
const err = (peer: string, code: string): Effects => ({ out: [{ to: [peer], msg: { t: 'p_error', code } }], close: [] });

/** The made room as every member sees it (null: none). */
export function madeView(p: Party): Record<string, unknown> | null {
  const m = p.made;
  return m ? { id: m.id, def: m.def, ver: m.ver, room: m.room, players: m.players.map((x) => ({ ...x })), max: MADE_MAX } : null;
}
const madeFrames = (p: Party, h: TogetherHelpers): Effects => ({ out: [{ to: h.live(p).map((m) => m.peer), msg: { t: 'p_made', made: madeView(p) } }], close: [] });

/** A member left the party for good (party.ts remove): out of the city room and the made room. Frames to send, if any. */
export function togetherGone(p: Party, peer: string, h: TogetherHelpers): Effects {
  const fx = none();
  const m = p.made;
  if (m && m.players.some((x) => x.peer === peer)) {
    m.players = m.players.filter((x) => x.peer !== peer);
    if (!m.players.length) p.made = null;
    fx.out.push(...madeFrames(p, h).out);
  }
  return fx;
}

/** One of the three new messages, or null (not ours: party.ts answers unknown_message as before). */
export function handleTogether(p: Party, me: Member, msg: Record<string, unknown>, now: number, rand: () => string, h: TogetherHelpers): Effects | null {
  const peer = me.peer;
  switch (msg.t) {
    case 'p_city': {
      if (msg.on === false) {
        if (!me.city) return none();
        me.city = false;
        return { out: [{ to: h.audience(p, me, (m) => m.city === true), msg: { t: 'p_city_gone', from: peer } }], close: [] };
      }
      // over the limit: dropped quietly (a page sends at most 10 a second; an error frame each time would be the flood)
      if (h.limited(me, 'city', now)) return none();
      // the look only from an adult's ticket: a teen's look never leaves their device, so friends see the default look
      const place = cleanPlace(msg, me.adult);
      if (!place) return err(peer, 'bad_place');
      me.city = true;
      return { out: [{ to: h.audience(p, me, (m) => m.city === true), msg: { t: 'p_city', from: peer, ...place } }], close: [] };
    }
    case 'p_watch': {
      if (h.limited(me, 'control', now)) return err(peer, 'slow_down');
      const s = p.start;
      const mode = s ? ONLINE_MODES.find((m) => m.id === s.mode) : undefined;
      const playing = s ? [...s.seats].filter(([member, seat]) => !!seat && p.members.get(member)?.connected).map(([member]) => member) : [];
      if (!s || !mode || s.resulted || now < s.at || now - s.at > WATCH_MAX_MS || !playing.length) return { out: [{ to: [peer], msg: { t: 'p_watch', none: true } }], close: [] };
      // a receive-only seat: lib/net/seats.ts isWatcherPeer (`w…`) sends nothing and runs nothing
      return { out: [{ to: [peer], msg: { t: 'p_watch', id: s.id, mode: mode.id, title: mode.title, path: mode.path, room: s.room, playing, peer: `w${rand()}` } }], close: [] };
    }
    case 'p_made': {
      if (h.limited(me, 'control', now)) return err(peer, 'slow_down');
      const cur = p.made ?? null;
      if (msg.leave === true) {
        if (!cur || !cur.players.some((x) => x.peer === peer)) return none();
        return togetherGone(p, peer, h);
      }
      const ref = cleanMadeRef(msg);
      if (!ref) return err(peer, 'bad_made');
      if (cur && (cur.def !== ref.def || cur.ver !== ref.ver)) {
        // one made room at a time per party: another game's room must empty first (its players leave it)
        if (cur.players.some((x) => x.peer !== peer)) return err(peer, 'made_busy');
        p.made = null;
      }
      const room = p.made ?? null;
      if (!room) {
        p.made = { id: rand(), def: ref.def, ver: ref.ver, room: `mg-${p.code}-${rand()}`, players: [{ peer, seat: `h${rand()}` }] };
        return madeFrames(p, h);
      }
      if (room.players.some((x) => x.peer === peer)) return { out: [{ to: [peer], msg: { t: 'p_made', made: madeView(p) } }], close: [] };
      if (room.players.length >= MADE_MAX) return err(peer, 'full');
      let k = 1;
      while (room.players.some((x) => x.seat === `net${k}`)) k++;   // the first free seat (a player who left frees theirs)
      room.players.push({ peer, seat: `net${k}` });
      return madeFrames(p, h);
    }
  }
  return null;
}
