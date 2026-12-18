// lane/made-mp (WORLD-LOCATIONS-SPEC §4d/§4e): THE APPROVED MADE GAMES — the only made games anything lists.
//
// "Moderation before a made game is joinable publicly: approved through the review board, with takedown. An unapproved game is
// playable only by its maker and invited friends, never listed in the world." Nothing is approved yet, so the list is EMPTY: the
// party room shows no made-game row, the portals stay dark, and the made game's page (/play/shared/[token], its made branch)
// finds nothing. The owner fills it by review, like the published venues (published.ts): a reviewed entry committed here, with
// the share token the maker gave him, the def as the Studio exported it, its title and the maker's card name.
//
// Every entry is read through the same checks at load as at review (madeGames.test.ts runs them on the committed list in CI): the
// mode sanitiser, "something to do" (modeProblems), the multiplayer check (publishGate.ts multiplayerGate: a seeded bot match with
// every seat filled must finish), and the text screen on every text a player will read (the name, the result lines). An entry that
// fails any of them is never served. Practice only: an approved made game posts no session and pays nothing.

import { sanitizeModeDef, modeProblems, type StudioModeDef } from './modeDef';
import { multiplayerGate } from './publishGate';
import { screenShareText } from './shareScreen';
import { madeTextProblem } from './madeText';

export { madeTextProblem, madeTexts } from './madeText';

export interface ApprovedMadeGame {
  /** the share token the maker gave the owner (the portal's and the page's key) */
  token: string;
  /** its version: netd's made room names the def id and this, so every peer loads the same game */
  ver: number;
  title: string;
  /** the maker's card name, as approved */
  maker: string;
  /** the def as exported (sanitised again at load) */
  def: unknown;
}

/** Reviewed and approved by the owner. EMPTY: nothing is approved yet. */
export const APPROVED_MADE_GAMES: readonly ApprovedMadeGame[] = [];

export interface ServedMadeGame { token: string; ver: number; title: string; maker: string; def: StudioModeDef }

/** An entry as it may be served, or the reasons it may not. */
export function readApproved(e: ApprovedMadeGame): { ok: true; game: ServedMadeGame } | { ok: false; problems: string[] } {
  const def = sanitizeModeDef(e.def);
  if (!def) return { ok: false, problems: ['not a made game'] };
  const problems = [...modeProblems(def), ...multiplayerGate(def).problems];
  const bad = madeTextProblem(def) ?? (screenShareText(e.title).ok ? null : e.title);
  if (bad) problems.push(`a word that is not allowed (“${bad}”)`);
  if (!/^[A-Za-z0-9_-]{32}$/.test(e.token)) problems.push('not a share token');
  if (!Number.isInteger(e.ver) || e.ver < 1 || e.ver > 9999) problems.push('a bad version');
  return problems.length ? { ok: false, problems } : { ok: true, game: { token: e.token, ver: e.ver, title: e.title, maker: e.maker, def } };
}

/** The approved game a share token opens, or null (not approved, or it fails a check). */
export function approvedMadeByToken(token: string, list: readonly ApprovedMadeGame[] = APPROVED_MADE_GAMES): ServedMadeGame | null {
  const e = list.find((x) => x.token === token);
  if (!e) return null;
  const r = readApproved(e);
  return r.ok ? r.game : null;
}

/** Every approved game that passes its checks (the party room's made-game rows read this). */
export function approvedMadeGames(list: readonly ApprovedMadeGame[] = APPROVED_MADE_GAMES): ServedMadeGame[] {
  return list.map(readApproved).flatMap((r) => (r.ok ? [r.game] : []));
}
