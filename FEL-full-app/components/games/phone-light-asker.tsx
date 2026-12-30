'use client';

// lane/art-on: asks once whether this account may try the soft light on a phone (lib/babylon/core/phoneLightTry.ts), only on an address that asks for it.
// The question and the answer are the body rating's try's own (app/api/prq/try): the owner's account, yes or no. It draws nothing.
import { useEffect } from 'react';
import { answerPhoneLight, phoneLightAsked } from '@/lib/babylon/core/phoneLightTry';

export async function mayTryPhoneLight(fetcher: typeof fetch): Promise<boolean> {
  try { const r = await fetcher('/api/prq/try', { credentials: 'same-origin' }); return r.ok && ((await r.json()) as { may?: unknown }).may === true; } catch { return false; }
}

/** Asks and passes the answer on, if the address asks for the try; otherwise nothing leaves the page. */
export async function askPhoneLight(search: string, fetcher: typeof fetch): Promise<void> {
  if (phoneLightAsked(search)) answerPhoneLight(await mayTryPhoneLight(fetcher));
}

export function PhoneLightAsker() {
  useEffect(() => { void askPhoneLight(window.location.search, fetch); }, []);
  return null;
}
