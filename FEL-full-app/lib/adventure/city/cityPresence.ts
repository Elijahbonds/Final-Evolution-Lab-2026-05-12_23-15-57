/**
 * LANTERNSIDE, PHASE 10 "TOGETHER" — the rules (lane/city-c10; docs/WORLD-LOCATIONS-SPEC.md §6 phase 10, §5.7, §4e Stages B and C).
 * No Babylon here: the page and the tests read it; the figures are cityPresenceView.ts.
 *
 *   presence   your party's members in /play/city see each other: where they are, which way they face, what they are doing and
 *              (an adult's) their look's colours, over the party's own connection (lib/party/social/together.ts; netd together.ts).
 *              Party only: no strangers, no public room (decision 22, "your party only walks your city"). Never recorded.
 *   phones     a friend is a person: on a phone at most PHONE_PER_STAND friends are drawn (they are one stand), the nearest within
 *              PHONE_NEAR_M, and each one drawn takes a place of city-c8's six (the crowd draws PHONE_MAX_PEOPLE − friends): the caps
 *              are never raised. Every friend is ONE mesh together (one draw), no texture, no skinned body.
 *   the bench  at a court with a party seat, the host's "Play with your party" seats the members standing at the bench (within
 *              BENCH_R of its ring), through the existing Start together (5 s countdown, Cancel, decliners stay); the rest stay.
 *   watch      a friend playing a party game shows "playing now" on that game's court door, with Watch: the existing receive-only
 *              seat (`?net=<room>&peer=w…`, lib/net/seats.ts isWatcherPeer; the countdown card's own Watch).
 *   made games the Made-Game Portals show who in your party is in a portal game's room (§4e Stage C) and Join / Watch, which wait on
 *              the made game's page reading a netd seat (MADE_NET_SEAT: true since lane/made-mp). Only curated, approved
 *              portals are ever shown (CITY_PORTALS; empty today).
 *
 * Knob (group "City · together"): `city.presence` ships 0 — the owner has not redeployed netd nor run the two-phone test. 0 = nothing
 * of this is constructed: no frame is sent, nothing is drawn, the page shows nothing new (tested).
 */

import { feel } from '@/lib/feel-panel/feel';
import { ONLINE_MODES } from '@/server/netd/src/partyRules';
import { CITY_ACTS, type CityAct, type CityLook } from '@/server/netd/src/togetherRules';
import { activityLine } from '@/lib/party/social/activity';
import { CITY_PARTY_PLACES } from './cityLinks';
import { DESKTOP_NEAR_M, PHONE_MAX_PEOPLE, PHONE_NEAR_M, PHONE_PER_STAND } from './cityLifePeople';
import type { Remote, WatchOffer, MadeView } from '@/lib/party/social/together';

/** city.presence: 1 = your party in the city (presence, the bench, Watch, the portals' rooms). Ships 0: the owner's netd redeploy
 *  and two-phone test come first (docs/FEEL-PANEL.md, "city-c10"). */
export const CITY_PRESENCE = 0;
export const cityPresenceOn = (): boolean => feel('city.presence', CITY_PRESENCE) >= 0.5;

/** A desktop draws up to the party's other five. */
export const DESKTOP_FRIENDS_MAX = 5;
/** On a phone friends are one stand: city-c8's per-stand cap. */
export const PHONE_FRIENDS_MAX = PHONE_PER_STAND;
/** Standing within this of a party court's ring is "at the bench" (m). [TUNE] */
export const BENCH_R = 12;
/** A made game's page reads a netd seat (`?net=&peer=`). lane/made-mp: true — the approved made game's page (/play/shared/[token],
 *  components/nexus-studio/made-game-page.tsx) reads it, proven on the two-tab loopback against a local netd (docs/FEEL-PANEL.md,
 *  "made-mp"). Join and Watch still show only with `city.presence` on (0) and an approved portal (none). Was false (city-c10). */
export const MADE_NET_SEAT = true;

/** The friends drawn for a player at (x, z): the nearest within reach, a phone's few (PHONE_FRIENDS_MAX), a desktop's five. */
export function friendsDrawn<R extends Pick<Remote, 'x' | 'z' | 'peer'>>(remotes: readonly R[], x: number, z: number, phone: boolean): R[] {
  const reach = phone ? PHONE_NEAR_M : DESKTOP_NEAR_M;
  return remotes.map((r) => ({ r, d: Math.hypot(r.x - x, r.z - z) })).filter((w) => w.d <= reach)
    .sort((a, b) => a.d - b.d || (a.r.peer < b.r.peer ? -1 : 1)).slice(0, phone ? PHONE_FRIENDS_MAX : DESKTOP_FRIENDS_MAX).map((w) => w.r);
}
/** City-c8's crowd on a phone, with this many friends drawn: the six never grows; the friends take their places first. */
export const crowdCapWith = (friends: number): number => Math.max(0, PHONE_MAX_PEOPLE - friends);

/** What a body is doing, from its speed (m/s) and its ride. [TUNE] */
export function actOf(speed: number, ride: string): CityAct {
  if (ride === 'bike' || ride === 'board') return ride;
  return speed < 0.3 ? 'idle' : speed < 4.5 ? 'walk' : 'run';
}
export const isAct = (a: unknown): a is CityAct => (CITY_ACTS as readonly string[]).includes(a as string);

/** The look this page sends: the hero's own colours, or null for a look that stays on the device (a teen's, lookLocal) or no adult
 *  rights on the party's ticket. netd drops a teen's look anyway; this page does not send one. */
export function lookToSend(id: { lookLocal?: boolean; face: { skinTone: string; hairColor: string }; palette: { jersey: string; shorts: string; shoes: string } } | null, adultRights: boolean): CityLook | null {
  if (!id || id.lookLocal || !adultRights) return null;
  const hex = (v: string) => (/^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : undefined);
  const out: CityLook = { skin: hex(id.face.skinTone), hair: hex(id.face.hairColor), top: hex(id.palette.jersey), bottom: hex(id.palette.shorts), shoes: hex(id.palette.shoes) };
  for (const k of Object.keys(out) as Array<keyof CityLook>) if (!out[k]) delete out[k];
  return Object.keys(out).length ? out : null;
}

// ── the doors ────────────────────────────────────────────────────────────────────────────────────────────────────────────

interface MemberLike { peer: string; name: string; connected: boolean; activity: string | null; host?: boolean; pub?: string }

/** The friends playing a party game now (their activity line names an online mode: existing party presence). */
export function playingNow(members: readonly MemberLike[], you: string | null): Array<{ peer: string; name: string; mode: string }> {
  const lines = new Map(ONLINE_MODES.map((m) => [activityLine(m.id, ''), m.id]));
  return members.filter((m) => m.peer !== you && m.connected && m.activity && lines.has(m.activity)).map((m) => ({ peer: m.peer, name: m.name, mode: lines.get(m.activity!)! }));
}
/** The friends playing now at this court's game (its party seat's mode). Empty where the spot has no party seat. */
export function doorPlaying(spot: string | null | undefined, members: readonly MemberLike[], you: string | null): Array<{ peer: string; name: string; mode: string }> {
  const mode = spot ? CITY_PARTY_PLACES[spot]?.mode : undefined;
  return mode ? playingNow(members, you).filter((p) => p.mode === mode) : [];
}
/** Where Watch goes: the game's page on its receive-only seat, back to the city beside the door after. */
export function watchHref(o: WatchOffer, spot: string): string {
  return `${o.path}?${new URLSearchParams({ net: o.room, peer: o.peer, party: '1', from: 'city', spot, ...(o.st ? { st: o.st } : {}) }).toString()}`;
}

/** The friends at the bench (within BENCH_R of the court's ring), nearest first. */
export function benchFriends<R extends Pick<Remote, 'x' | 'z' | 'peer'>>(at: readonly [number, number], remotes: readonly R[], r = BENCH_R): R[] {
  return remotes.filter((q) => Math.hypot(q.x - at[0], q.z - at[1]) <= r).sort((a, b) => Math.hypot(a.x - at[0], a.z - at[1]) - Math.hypot(b.x - at[0], b.z - at[1]));
}
/**
 * The host's Start together for the run at this bench: the host and the friends at the bench seated first, only that many (`humans`,
 * the bracket1 field: a server without it seats everyone, as today), capped at the mode's seats. Null when nobody else is at the bench
 * (the plain Start together then, as C2's button does).
 */
export function benchStart(mode: string, you: string, bench: readonly string[]): { t: 'p_start'; mode: string; order: string[]; humans: number } | null {
  const m = ONLINE_MODES.find((x) => x.id === mode);
  const order = [you, ...bench.filter((p) => p !== you)];
  if (!m || order.length < 2) return null;
  return { t: 'p_start', mode, order: order.slice(0, m.humans), humans: Math.min(order.length, m.humans) };
}

/** A portal game's room: who of your party is in it (names), when the room is that game's. */
export function madeOnPortal(portal: { def?: string }, made: MadeView | null, members: readonly MemberLike[]): string[] {
  if (!portal.def || !made || made.def !== portal.def) return [];
  const names = new Map(members.map((m) => [m.peer, m.name]));
  return made.players.map((p) => names.get(p.peer)).filter((n): n is string => !!n);
}
/** Join (a free seat) and Watch (a receive-only seat) for a portal game's room; null while made-game pages read no seat. */
export function madeHrefs(token: string, made: MadeView, you: string | null, watcher: string, netSeat = MADE_NET_SEAT): { join: string | null; watch: string } | null {
  if (!netSeat) return null;
  const base = `/play/shared/${encodeURIComponent(token)}`;
  const mine = made.players.find((p) => p.peer === you)?.seat ?? null;
  const q = (peer: string, st?: string) => `${base}?${new URLSearchParams({ net: made.room, peer, party: '1', from: 'city', spot: 'com.portals', ...(st ? { st } : {}) }).toString()}`;
  // Join: your seat once netd has given you one (Together.joinMade first); Watch: a receive-only seat, any time
  // netd-redeploy (signed seats): with a server that signs them, each goes with its ticket, and Watch is the seat the server signed
  return { join: mine ? q(mine, made.st) : null, watch: made.watch ? q(made.watch.peer, made.watch.st) : q(watcher) };
}

// ── the page's store: the friends' name chips (the mode writes their screen places a few times a second) ───────────────────

export interface Chip { peer: string; name: string; x: number; y: number }
class TogetherUi {
  private chips: readonly Chip[] = [];
  private readonly listeners = new Set<() => void>();
  getSnapshot = (): readonly Chip[] => this.chips;
  subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  set(c: readonly Chip[]): void {
    const same = c.length === this.chips.length && c.every((q, i) => q.peer === this.chips[i].peer && q.name === this.chips[i].name && Math.abs(q.x - this.chips[i].x) < 1 && Math.abs(q.y - this.chips[i].y) < 1);
    if (same) return;
    this.chips = c; this.listeners.forEach((fn) => fn());
  }
}
export const togetherUi = new TogetherUi();

/** How many of city-c8's six a phone's friends take now (the mode sets it; city-c8's life view reads it). 0 = today. */
let peopleReserve = 0;
export const cityPeopleReserve = (): number => peopleReserve;
export const setCityPeopleReserve = (n: number): void => { peopleReserve = Math.max(0, Math.min(PHONE_MAX_PEOPLE, Math.floor(n))); };
