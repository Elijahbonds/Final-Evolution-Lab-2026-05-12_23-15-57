// The person's device: ask the reader, and score here. Pure apart from the fetch.
import type { PrqRealData } from './server';
import { bodyPrq, type BodyPrq } from './score';
import type { Sex } from './norms';

/** The route's answer: the rows, and the key this device keeps the person's typed tests under. */
export type PrqRealAnswer = PrqRealData & { owner?: string };

/** The person's own results, or null: signed out, offline, or a broken answer. Never throws. */
export async function fetchPrqReal(fetcher: typeof fetch = fetch): Promise<PrqRealAnswer | null> {
  try {
    const r = await fetcher('/api/prq/real', { credentials: 'same-origin' });
    const d = r.ok ? ((await r.json()) as PrqRealAnswer | null) : null;
    return d && Array.isArray(d.results) && Array.isArray(d.movement) ? d : null;
  } catch { return null; }
}

// several places draw the rating at once (the top bar, the Profile tab's two pieces): one request for all of them
let asked: { owner: string; at: number; answer: Promise<PrqRealData | null> } | null = null;
export const accountBody = (owner: string): Promise<PrqRealData | null> => {
  if (!asked || asked.owner !== owner || Date.now() - asked.at > 5000) asked = { owner, at: Date.now(), answer: fetchPrqReal() };
  return asked.answer;
};

/** `sex` comes from this device and goes nowhere. Null (never asked yet): compared with the middle of men and women. */
export const scoreOf = (d: PrqRealData, sex: Sex | null = null, now: Date = new Date()): BodyPrq =>
  bodyPrq({ dobYear: d.dobYear, sex, teen: d.who === 'teen' }, d.results, d.movement, now);
