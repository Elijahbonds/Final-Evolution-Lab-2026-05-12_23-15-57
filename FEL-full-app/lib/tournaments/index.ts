/**
 * lib/tournaments — quality pass 21 (audit Phase 14, third pass): tournaments. Live tournaments between people and spectator
 * arenas are a DESIGN (docs/DESIGN-TOURNAMENTS-SPECTATORS.md): they wait on the shared-hub server (pass 19) and the moderation
 * policy (pass 22), both the owner's decisions. What is built is what is safe today:
 *
 *   model.ts     the tournament model: formats as data, seeding, byes, results, tie-breaks, the table, a champion (pure)
 *   solo.ts      the solo tournament: one player against the city's named opponents, rebuilt from the player's results (pure)
 *   cast.ts      the one door to Reputation and Tournament Hype (read API, and the existing World Event entry)
 *   progress.ts  this device's copy (localStorage, one versioned key)
 *   lines.ts     every word shown
 *   switches.ts  tourney.solo, tourney.reputation (both 0)
 *
 * THIS FILE IS THE DEVICE API the card and the end card call. Every call answers "nothing" with tourney.solo at 0, WITHOUT
 * looking at a store. Nothing here talks to a server, pays anything, or is read by a stat, a score, a difficulty or a payout.
 * It adds no way for one person to reach another: every opponent is a city roster character.
 */
import { creditTitle, eventInfo, eventToday, soloVenue, type RepDeviceOpts, type SoloVenue } from './cast';
import { GAME_WORDS, TOURNEY_COPY, roundHeading, roundName } from './lines';
import { formatById, hashText, type TournamentKind } from './model';
import { browserTourneyStore, readTourney, subscribeTourney, writeTourney, type SoloActive, type TourneySaved, type TourneyStorage } from './progress';
import {
  EVENT_TOURNAMENTS, VENUE_BRACKETS, YOU, roundViews, soloDefByKey, soloNext, soloRank, soloTournament, tableRows,
  type MatchView, type SoloDef, type TableRow,
} from './solo';
import { tournamentReputationOn, tournamentsOn } from './switches';

export { subscribeTourney, type TourneyStorage } from './progress';
export { tournamentsOn } from './switches';
export type { MatchView, SideView, TableRow } from './solo';

/** assumption: an entered tournament stays open this many days; after that it lapses (it is dropped, not filed as a finish). */
export const TOURNEY_OPEN_DAYS = 7;
/** assumption: the most tournaments offered on the card at once (big games first, then the venues, turning with the day). */
export const TOURNEY_OFFERS_SHOWN = 4;
/** Where the card lives (the end card's way back). */
export const TOURNEY_HOME_HREF = '/train#tournaments';

/** Tests and the rig: the device store (default: this browser's localStorage), the clock, and Reputation's own device options. */
export interface TourneyOpts { store?: TourneyStorage | null; now?: () => number; rep?: RepDeviceOpts }
const storeOf = (o?: TourneyOpts): TourneyStorage | null => (o?.store === undefined ? browserTourneyStore() : o.store);
/** The day (days since 1970-01-01 UTC: the reputation ledger's and the hype calendar's day). */
export const tourneyToday = (o?: TourneyOpts): number => Math.floor((o?.now ?? Date.now)() / 86_400_000);
const repOpts = (o?: TourneyOpts): RepDeviceOpts | undefined => o?.rep ?? (o?.now ? { now: o.now } : undefined);

export interface OfferView {
  key: string;
  name: string;
  venue: string;
  /** A big game from the hype calendar, played today. */
  event: boolean;
  kind: TournamentKind;
  formatWords: string;
  formatHow: string;
  /** How many are in the draw, the player included. */
  field: number;
  href: string;
}
export interface RoundBlock { index: number; heading: string; matches: MatchView[] }
export interface ActiveView {
  id: string;
  key: string;
  name: string;
  venue: string;
  event: boolean;
  kind: TournamentKind;
  formatWords: string;
  formatHow: string;
  rounds: RoundBlock[];
  table: TableRow[];
  /** The player's next game: who, which round, and the real route of the game. Null when out or done. */
  next: { opponentName: string; round: string; href: string; label: string } | null;
  done: boolean;
  left: boolean;
  /** How it ended, in words (empty while it is still going). */
  ending: string;
  rank: number;
  of: number;
}
export interface PastView { key: string; day: number; line: string }
export interface TournamentBoard { active: ActiveView | null; offers: OfferView[]; past: PastView[] }

interface Resolved { def: SoloDef; venue: SoloVenue; name: string }
function resolve(def: SoloDef | undefined): Resolved | null {
  const venue = def ? soloVenue(def.host) : null;
  if (!def || !venue) return null;
  const name = def.kind === 'event' ? eventInfo(def.key)?.name ?? '' : TOURNEY_COPY.venueBracket(venue.venue, GAME_WORDS[def.host] ?? '');
  return name ? { def, venue, name } : null;
}

/** Today's tournaments, all of them: each venue's own bracket, or the big game when the hype calendar has one there today. */
function offersToday(today: number, o?: TourneyOpts): Resolved[] {
  const events: Resolved[] = [], venues: Resolved[] = [];
  const liveAt = new Map<string, string | null>();
  for (const v of VENUE_BRACKETS) {
    const venue = soloVenue(v.host);
    if (!venue) continue;
    if (!liveAt.has(venue.place)) liveAt.set(venue.place, eventToday(venue.place, repOpts(o)));
    const event = EVENT_TOURNAMENTS.find((e) => e.key === liveAt.get(venue.place) && e.host === v.host);
    const r = resolve(event ?? v);
    if (r) (event ? events : venues).push(r);
  }
  const turn = venues.length ? today % venues.length : 0;
  return [...events, ...venues.slice(turn), ...venues.slice(0, turn)];
}
const offerView = (r: Resolved): OfferView => {
  const f = formatById(r.def.format)!;
  return {
    key: r.def.key, name: r.name, venue: r.venue.venue, event: r.def.kind === 'event', kind: f.kind,
    formatWords: TOURNEY_COPY.format[f.kind], formatHow: TOURNEY_COPY.formatHow[f.kind], field: r.def.field.length + 1, href: r.venue.href,
  };
};

/** The saved tournament when it is still one: a known key, entered today or in the last TOURNEY_OPEN_DAYS, never in the future. */
function liveActive(saved: TourneySaved, today: number): { a: SoloActive; r: Resolved } | null {
  const a = saved.active;
  const r = a ? resolve(soloDefByKey(a.key)) : null;
  if (!a || !r || a.day > today || today - a.day > TOURNEY_OPEN_DAYS) return null;
  return { a, r };
}
const build = (a: SoloActive, r: Resolved) => soloTournament(r.def, a.day, a.results, a.left, TOURNEY_COPY.you);

function activeView(a: SoloActive, r: Resolved): ActiveView | null {
  const t = build(a, r);
  if (!t) return null;
  const f = formatById(r.def.format)!;
  const next = soloNext(t);
  const { rank, of } = soloRank(t);
  const champion = t.entrants.find((e) => e.id === t.champion)?.name ?? '';
  const ending = !t.done ? '' : t.champion === YOU ? TOURNEY_COPY.youChampion(r.name)
    : `${champion ? TOURNEY_COPY.champion(champion) : TOURNEY_COPY.noTitle} ${a.left ? TOURNEY_COPY.youLeft : TOURNEY_COPY.finished(rank, of)}`;
  return {
    id: t.id, key: r.def.key, name: r.name, venue: r.venue.venue, event: r.def.kind === 'event', kind: f.kind,
    formatWords: TOURNEY_COPY.format[f.kind], formatHow: TOURNEY_COPY.formatHow[f.kind],
    rounds: roundViews(t).map((rv) => ({ index: rv.index, heading: roundHeading(f.kind, t.rounds, rv.index), matches: rv.matches })),
    table: tableRows(t),
    next: next ? { opponentName: next.opponentName, round: roundName(f.kind, t.rounds, next.match.round), href: r.venue.href, label: TOURNEY_COPY.play(r.venue.venue) } : null,
    done: t.done, left: a.left, ending, rank, of,
  };
}

/** Everything the card draws, or null with the switch off (no store is looked at). */
export function tournamentBoard(o?: TourneyOpts): TournamentBoard | null {
  if (!tournamentsOn()) return null;
  const today = tourneyToday(o);
  const saved = readTourney(storeOf(o));
  const live = liveActive(saved, today);
  const active = live ? activeView(live.a, live.r) : null;
  const offers = !active || active.done ? offersToday(today, o).slice(0, TOURNEY_OFFERS_SHOWN).map(offerView) : [];
  const past = [...saved.past].reverse().slice(0, 3).flatMap((p) => {
    const r = resolve(soloDefByKey(p.key));
    return r ? [{ key: p.key, day: p.day, line: TOURNEY_COPY.pastLine(r.name, p.rank, p.of) }] : [];
  });
  return { active, offers, past };
}

/** Enter one of today's tournaments. False when nothing changed: the switch is off, it is not on today, or one is still going. */
export function enterTournament(key: string, o?: TourneyOpts): boolean {
  if (!tournamentsOn()) return false;
  const today = tourneyToday(o);
  if (!offersToday(today, o).some((r) => r.def.key === key)) return false;
  const st = storeOf(o);
  const saved = readTourney(st);
  const live = liveActive(saved, today);
  if (live && !build(live.a, live.r)?.done) return false;
  return writeTourney({ ...saved, active: { key, day: today, results: [], left: false } }, st);
}

const filed = (saved: TourneySaved, a: SoloActive, rank: number, of: number): TourneySaved['past'] =>
  [...saved.past.filter((p) => !(p.key === a.key && p.day === a.day)), { key: a.key, day: a.day, rank, of }];

/** Leave the tournament being played: the games not played are forfeited, the rest is played out, and it is filed. */
export function leaveTournament(o?: TourneyOpts): boolean {
  if (!tournamentsOn()) return false;
  const st = storeOf(o);
  const saved = readTourney(st);
  const live = liveActive(saved, tourneyToday(o));
  if (!live || live.a.left || build(live.a, live.r)?.done) return false;
  const a: SoloActive = { ...live.a, left: true };
  const t = build(a, live.r);
  if (!t) return false;
  const { rank, of } = soloRank(t);
  return writeTourney({ ...saved, active: a, past: filed(saved, a, rank, of) }, st);
}

/** A finished run, as the end card knows it (the same facts pass 14's feed reads). */
export interface TourneyRun {
  mode: string;
  /** The server accepted and paid the run (not a NO PLAY, not refused). */
  accepted: boolean;
  sessionId: string | null | undefined;
  won: boolean;
  score: number;
  opponentScore?: number | null;
  /** The opponent was a real player: never a bracket game. */
  versusPlayer?: boolean;
}
export interface TourneyOutcome {
  tournament: string;
  /** What happened, and what comes next (or how it ended). */
  line: string;
  after: string;
  done: boolean;
  youWon: boolean;
  /** The next game's route and words, when there is one. */
  next: { href: string; label: string } | null;
  back: { href: string; label: string };
}

/**
 * THE FEED: a finished run counts as the player's next bracket game when a tournament is being played, the run is in that
 * tournament's game, the server accepted it, and it has not been counted. Null when nothing was counted. It reads the run's own
 * result and changes nothing about it.
 */
export function recordTournamentRun(run: TourneyRun, o?: TourneyOpts): TourneyOutcome | null {
  if (!tournamentsOn()) return null;
  if (!run.accepted || run.versusPlayer || typeof run.sessionId !== 'string' || !run.sessionId) return null;
  const st = storeOf(o);
  const saved = readTourney(st);
  const live = liveActive(saved, tourneyToday(o));
  if (!live || live.a.left || live.r.venue.mode !== run.mode) return null;
  const mark = hashText(run.sessionId).toString(36);
  if (saved.seen.includes(mark)) return null;
  const before = build(live.a, live.r);
  const facing = before ? soloNext(before) : null;
  if (!before || before.done || !facing) return null;

  const score = Number.isFinite(run.score) ? Math.max(0, Math.min(9999, Math.round(run.score))) : 0;
  const opp = typeof run.opponentScore === 'number' && Number.isFinite(run.opponentScore) ? Math.max(0, Math.min(9999, Math.round(run.opponentScore))) : null;
  const a: SoloActive = { ...live.a, results: [...live.a.results, { won: !!run.won, score, opp }] };
  const t = build(a, live.r);
  if (!t || t === before) return null;
  const { rank, of } = soloRank(t);
  const youWon = t.done && t.champion === YOU;
  if (!writeTourney({ active: a, past: t.done ? filed(saved, a, rank, of) : saved.past, seen: [...saved.seen, mark] }, st)) return null;
  // a title counts once at the venue through the existing World Event entry (its own caps; nothing with rep.reputation off)
  if (youWon && tournamentReputationOn()) creditTitle(live.r.venue.place, t.id, repOpts(o));

  const f = formatById(live.r.def.format)!;
  const next = soloNext(t);
  const champion = t.entrants.find((e) => e.id === t.champion)?.name ?? '';
  const after = next ? TOURNEY_COPY.nextUp(next.opponentName, roundName(f.kind, t.rounds, next.match.round))
    : !t.done ? '' : youWon ? TOURNEY_COPY.youChampion(live.r.name)
      : `${champion ? TOURNEY_COPY.champion(champion) : TOURNEY_COPY.noTitle} ${TOURNEY_COPY.finished(rank, of)}`;
  return {
    tournament: live.r.name,
    line: run.won ? TOURNEY_COPY.wonGame(facing.opponentName) : TOURNEY_COPY.lostGame(facing.opponentName),
    after, done: t.done, youWon,
    next: next ? { href: live.r.venue.href, label: TOURNEY_COPY.play(live.r.venue.venue) } : null,
    back: { href: TOURNEY_HOME_HREF, label: TOURNEY_COPY.backToDraw },
  };
}
