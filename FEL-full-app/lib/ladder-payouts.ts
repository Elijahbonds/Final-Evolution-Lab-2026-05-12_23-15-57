// LADDER-FINALIZE-BLOCK-1 (owner 2026-11-09: "Ladder: leave entries open but pay no prizes until it's fixed").
//
// A weekly ladder entry is still the number a signed-in caller POSTs to /api/ladder/enter: it is held to the mode's
// ceiling (lib/arena-score-integrity.ts), but it is NOT tied to a real recorded run. The season's prize pool is Lab
// Credits (500 by default, split 50/30/20 in app/api/ladder/results/route.ts), so until every entry is tied to a real run
// no season is finalized and no prize is paid. Entries stay open; the leaderboard still shows.
//
// A code constant, not an env flag, on purpose: turning payouts back on must ship together with the change that ties
// entries to real runs (and its tests), not be one setting away. Off by default.
export const LADDER_ENTRIES_TIED_TO_RUNS = false as boolean;

/** The refusal POST /api/ladder/results returns while payouts are paused: nothing is read, written or paid. */
export const LADDER_PAYOUTS_PAUSED = {
  status: 409,
  body: {
    error: 'ladder_payouts_paused',
    message: 'Ladder prizes are paused until entries are tied to real runs. Entries stay open; no season is finalized and no Lab Credits are paid.',
  },
} as const;

/** Whether a ladder season may be finalized and its Lab Credit prizes paid. False until entries are tied to real runs. */
export function ladderPayoutsAllowed(): boolean {
  return LADDER_ENTRIES_TIED_TO_RUNS;
}

/** The one neutral line the ladder shows instead of any prize pool or prize amount while prizes are paused. */
export const LADDER_PRIZES_PAUSED_LINE = 'Prizes paused while we upgrade the ladder';

/**
 * Whether the ladder may show its prize pool and prize amounts (UI and GET /api/ladder/enter + /api/ladder/results).
 * Tied to the same constant as the payout: no prize is advertised while none can be paid.
 */
export function ladderPrizesShown(): boolean {
  return LADDER_ENTRIES_TIED_TO_RUNS;
}
