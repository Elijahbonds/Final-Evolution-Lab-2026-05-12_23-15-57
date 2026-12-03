// MQ-VEN — the Venice dunk quality pass (spec /workspace/fel-specs/mode-10-phase-2026-12-02/VENICE-DUNK-10-PHASE.md §1.1–1.2).
//
// One switch per phase, every one OFF by default: `fel.mq.venice.pN.<slug>` is the feel knob `mqVenice.pN<Slug>` (0/1) in
// lib/feel-panel/knobs.ts (group "Venice · quality pass"), its constant here, read through feel(id, CONSTANT). Off is today's
// game. And whatever the knob says, every MQ switch reads OFF in a staked, ranked or challenge run (playSwitchBlocked: an Arena
// duel, an async or link challenge, the Signature ladder, `?ranked`). The feel panel's own session gate still applies on top.
// Pure: no Babylon, no clock.
import { feel } from '../../../feel-panel/feel';
import { playSwitchBlocked } from '../DunkSlamVariant';

/** P1 — the input ledger (`fel.mq.venice.p1.inputLedger`, knob `mqVenice.p1InputLedger`). Default OFF. */
export const MQ_VEN_P1_INPUT_LEDGER = 0;

/** This page's query string ('' with no page: the server, a test). */
export function pageSearch(): string {
  try { return typeof location !== 'undefined' && typeof location.search === 'string' ? location.search : ''; } catch { return ''; }
}

// playSwitchBlocked parses the query string; the answer is kept per string so a hook read each frame does no parsing.
let lastSearch: string | null = null, lastBlocked = true;
function blocked(search: string): boolean {
  if (search !== lastSearch) { lastBlocked = playSwitchBlocked(search); lastSearch = search; }
  return lastBlocked;
}

/** A phase switch: its knob at 1 AND not a staked / ranked / challenge run. The knob is read first, so with it off nothing else is. */
export function mqVenOn(knob: number, search?: string): boolean {
  if (!(knob >= 0.5)) return false;
  return !blocked(search ?? pageSearch());
}

/** P1: is the input ledger on for this run? */
export function mqVenP1On(search?: string): boolean {
  return mqVenOn(feel('mqVenice.p1InputLedger', MQ_VEN_P1_INPUT_LEDGER), search);
}

/** Every MQ-VEN switch, for the global guards (MQ-VEN-5). A later phase appends its own row. */
export const MQ_VEN_SWITCHES: ReadonlyArray<{ readonly knob: string; readonly flag: string; readonly def: number; readonly on: (search?: string) => boolean }> = [
  { knob: 'mqVenice.p1InputLedger', flag: 'fel.mq.venice.p1.inputLedger', def: MQ_VEN_P1_INPUT_LEDGER, on: mqVenP1On },
];

/** Every player-facing MQ-VEN string (MQ-VEN-6 scans these). P1 is invisible: it has none. */
export const MQ_VEN_COPY: Readonly<Record<string, string>> = Object.freeze({});
