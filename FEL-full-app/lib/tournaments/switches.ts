/**
 * lib/tournaments/switches.ts — quality pass 21 (audit Phase 14, "Live tournaments and spectator arenas"): the switches. One
 * constant per switch, each a `tourney.*` row in lib/feel-panel/knobs.ts (group "Tournaments · quality pass 21"), `def` = the
 * constant.
 *
 * Both ship 0: nothing here has been seen on a screen or played (the pass was built headless). 0 = the app exactly as before:
 * no card, nothing counted, and the device store is never read or written.
 *
 * NOTHING HERE PAYS OR CHANGES A STAT. No switch in this file is read by a payout, a price, a score, a rating or a difficulty,
 * and neither opens a way to reach another person: a solo tournament is one player against the city's own named opponents.
 * `feel()` returns the constant on the server, in tests and wherever the feel panel is closed.
 */
import { feel } from '@/lib/feel-panel/feel';

const on = (v: number): boolean => v >= 0.5;

/** The solo tournament: the card on Train, the bracket, and the end card counting a bracket game. */
export const TOURNEY_SOLO = 0;
/** Winning a tournament counts once at its venue through Reputation (the existing World Event entry, with its own daily caps).
 *  Needs tourney.solo; counts nothing unless rep.reputation is on too. */
export const TOURNEY_REPUTATION = 0;

export const tournamentsOn = (): boolean => on(feel('tourney.solo', TOURNEY_SOLO));
export const tournamentReputationOn = (): boolean => tournamentsOn() && on(feel('tourney.reputation', TOURNEY_REPUTATION));
