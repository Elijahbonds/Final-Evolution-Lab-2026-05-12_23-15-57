// lastFormStore — the offline Last Form Standing bracket on this device (lane/hoops-online, 2026-12-08).
//
// The bracket lives in sessionStorage (this tab, gone when it closes): a short tournament is one sitting, and nothing about it is an
// account record. A game played from the bracket carries `?cup=<id>&m=<index>`; its end writes the result here (the 1v1 / 3v3 stage
// calls recordCupResult) and the results card offers "Back to the bracket". Every storage read and write is guarded: a private window
// with no storage plays the game and simply has no bracket to go back to.
import { parseCup, record, simulateBots, seeded, teamById, type Cup } from './lastForm';

export const LAST_FORM_KEY = 'fel-last-form';
export const LAST_FORM_HREF = '/play/last-form';

export function loadCup(): Cup | null {
  try { return parseCup(window.sessionStorage.getItem(LAST_FORM_KEY)); } catch { return null; }
}
export function saveCup(c: Cup | null): void {
  try { if (c) window.sessionStorage.setItem(LAST_FORM_KEY, JSON.stringify(c)); else window.sessionStorage.removeItem(LAST_FORM_KEY); } catch { /* no storage: no bracket */ }
}

/** The bracket game this page is playing (`?cup=&m=`), when it is the stored bracket's and still open. */
export function cupGameOf(search: string, cup: Cup | null = loadCup()): { cup: Cup; index: number } | null {
  let q: URLSearchParams;
  try { q = new URLSearchParams(search); } catch { return null; }
  const id = q.get('cup'), index = Number(q.get('m'));
  if (!cup || !id || id !== cup.id || cup.online || !Number.isInteger(index)) return null;
  const m = cup.matches[index];
  if (!m || m.winner || !m.a || !m.b) return null;
  return { cup, index };
}

/**
 * A bracket game ended on this page: the person's team won or lost, the score from their side. The bots' games it unlocks are
 * settled straight away. Returns the bracket as it now stands (null: not a bracket game, or already recorded).
 */
export function recordCupResult(search: string, won: boolean, mine: number, theirs: number): Cup | null {
  const g = cupGameOf(search);
  if (!g) return null;
  const m = g.cup.matches[g.index];
  const humanIsA = !!teamById(g.cup, m.a)?.human;
  const me = humanIsA ? m.a! : m.b!, them = humanIsA ? m.b! : m.a!;
  const score: [number, number] = humanIsA ? [mine, theirs] : [theirs, mine];
  let next = record(g.cup, g.index, won ? me : them, score);
  next = simulateBots(next, seeded(Date.now() & 0x7fffffff));
  saveCup(next);
  return next;
}

/** The results card's action on a bracket game. */
export function cupActions(search: string): Array<{ id: string; label: string; href: string }> | undefined {
  let q: URLSearchParams;
  try { q = new URLSearchParams(search); } catch { return undefined; }
  return q.get('cup') ? [{ id: 'last-form', label: 'Back to the bracket', href: LAST_FORM_HREF }] : undefined;
}
