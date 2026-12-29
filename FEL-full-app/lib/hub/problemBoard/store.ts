/**
 * PROBLEMS & IMPROVEMENTS BOARD: storage adapter.
 *
 * No database table exists for this board, and none is added by this lane. The draft schema is a spec only
 * (docs/HUB-PROBLEM-BOARD-DRAFT-MIGRATION.md) and needs a Cyber review and Elijah's own card before anything is applied.
 *
 * Until then the board lives in server memory for the life of the local process. It is seeded with sample cards so
 * the switched-on board can be reviewed locally. Nothing is written to Supabase, to disk or to git.
 */
import 'server-only';
import type { BoardState } from './types';
import { emptyBoard, invalidateStaleReviews } from './engine';
import { seedSampleBoard } from './samples';

const KEY = Symbol.for('fel.hub.problemBoard.state');
type Holder = { [KEY]?: BoardState };

export function getBoardState(): BoardState {
  const g = globalThis as Holder;
  if (!g[KEY]) g[KEY] = seedSampleBoard(emptyBoard());
  for (const card of g[KEY]!.cards) invalidateStaleReviews(card);
  return g[KEY]!;
}

/** Test helper: start again from the sample board. */
export function resetBoardState(): BoardState {
  const g = globalThis as Holder;
  g[KEY] = seedSampleBoard(emptyBoard());
  return g[KEY]!;
}
