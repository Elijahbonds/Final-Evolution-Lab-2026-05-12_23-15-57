/**
 * lib/rewards/chapterPayClient.ts — the story's two calls to the chapter pay pipe (lane/rewards-a, L7; app/api/adventure/
 * chapter-claim). Fire and forget: the pay is the server's, the story never waits on it, and a failure costs nothing (the
 * next visit claims again, and the server pays once). Nothing is sent while the knob rewards.chapterPay is 0.
 *
 *   chapterSeen(chapterId)       the first beat this visit plays in a chapter: stamps its start on the server (once a visit)
 *   chapterFinished(chapterId)   the chapter's end: asks for its pay
 *   claimFinished(flags)         on load: asks again for every chapter the save says is done (a refused or missed claim,
 *                                and Chapter 1 finished before the pipe existed)
 */
import { chapterPayOn } from './switches';

const CHAPTERS = ['ch01', 'ch02'] as const;
const seen = new Set<string>();

function post(chapterId: string, step: 'start' | 'claim'): void {
  if (!chapterPayOn() || typeof fetch !== 'function') return;
  fetch('/api/adventure/chapter-claim', {
    method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin',
    body: JSON.stringify({ chapterId, step }),
  }).catch(() => {});
}

export function chapterSeen(chapterId: string | null | undefined): void {
  if (!chapterId || seen.has(chapterId)) return;
  seen.add(chapterId);
  post(chapterId, 'start');
}

export function chapterFinished(chapterId: string | null | undefined): void {
  if (chapterId) post(chapterId, 'claim');
}

export function claimFinished(flags: Readonly<Record<string, unknown>> | null | undefined): void {
  if (!flags) return;
  for (const id of CHAPTERS) if (flags[`chapter.${id}.done`] === true) post(id, 'claim');
}
