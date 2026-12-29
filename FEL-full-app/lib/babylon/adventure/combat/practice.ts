/** Bodies to practise on (lane/open-fire, host/targets.ts): the player's own hits land on them; a partner leaves them alone. */
import type { AdventureActor } from '../contracts';
const PRACTICE = new WeakSet<AdventureActor>();
export const markPractice = (a: AdventureActor): void => { PRACTICE.add(a); };
export const isPractice = (a: AdventureActor): boolean => PRACTICE.has(a);
