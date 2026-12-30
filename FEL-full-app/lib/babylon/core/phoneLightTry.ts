// phoneLightTry — one visit's try of ui.phoneLight on the owner's own phone (lane/art-on, 2026-12-29).
//
// He opens a game with `?playtest=1&phonelight=1`: a playtest run pays nothing and records no score, and the light comes on for that visit alone, only after
// the server says that this account may. The same address without `phonelight=1` shows today's light beside it. Nothing is kept anywhere.
// The page asks the server (components/games/phone-light-asker.tsx, on /play only) and answers here. This file names no route on purpose: the Studio's
// play sessions load it too, and nothing they load may reach a real session's routes (lib/nexus-studio/playHere.test.ts). There nobody answers: no light.

/** Pure: does this address ask for the try? */
export function phoneLightAsked(search: string): boolean {
  const q = new URLSearchParams(search); return q.get('playtest') === '1' && q.get('phonelight') === '1';
}

let settle: (may: boolean) => void = () => {};
let answer = new Promise<boolean>((r) => { settle = r; });
/** The page's answer, once it has asked. The first one stands until the page is loaded again. */
export const answerPhoneLight = (may: boolean): void => settle(may);
/** Null: nobody asked (every visit but the owner's try). Otherwise the page's answer when it comes. Never rejects. */
export function phoneLightTry(search: string = typeof window === 'undefined' ? '' : window.location.search): Promise<boolean> | null {
  return phoneLightAsked(search) ? answer : null;
}
export const resetPhoneLightForTests = (): void => { answer = new Promise<boolean>((r) => { settle = r; }); };
