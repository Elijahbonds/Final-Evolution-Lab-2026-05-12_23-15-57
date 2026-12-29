// phoneLight — ui.phoneLight: the soft shading (ui.stylizedShading) on a phone too (lane/art-on, 2026-12-29).
//
// It ships 0. On the emulated phone, which draws in software, 3v3 was 6 percent slower with it, and a phone is never to be slower than it was. A real phone
// has a graphics chip, so one try on the owner's own decides. He opens a game with `?playtest=1&phonelight=1`: a playtest run pays nothing and records no
// score, the light comes on for that visit alone, and only after the server says that this account may (app/api/prq/try, the same question the body
// rating's try asks). Nothing is kept anywhere; the same address without `phonelight=1` shows today's light beside it.
import { feel } from '../../feel-panel/feel';

export const PHONE_LIGHT = 0;
export const phoneLightOn = (): boolean => { try { return feel('ui.phoneLight', PHONE_LIGHT) >= 0.5; } catch { return PHONE_LIGHT >= 0.5; } };

/** Pure: does this address ask for the try? */
export function phoneLightAsked(search: string): boolean {
  const q = new URLSearchParams(search); return q.get('playtest') === '1' && q.get('phonelight') === '1';
}

let answer: Promise<boolean> | null = null;
/** Null: nobody asked (every visit but the owner's try). Otherwise whether this account may; the server is asked once a page. Never rejects. */
export function phoneLightTry(search: string = typeof window === 'undefined' ? '' : window.location.search, fetcher: typeof fetch = fetch): Promise<boolean> | null {
  if (!phoneLightAsked(search)) return null;
  return answer ??= (async () => {
    try { const r = await fetcher('/api/prq/try', { credentials: 'same-origin' }); return r.ok && ((await r.json()) as { may?: unknown }).may === true; } catch { return false; }
  })();
}
export const resetPhoneLightForTests = (): void => { answer = null; };
