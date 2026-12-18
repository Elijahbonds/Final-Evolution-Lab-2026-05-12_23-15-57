// lane/made-mp (§4e): the texts of a made game a player reads, through the share links' text screen (shareScreen.ts). Light on
// purpose (no publish gate, no Babylon data): the made game's page and its net session import it.

import type { StudioModeDef } from './modeDef';
import { screenShareText } from './shareScreen';

/** Every text a player of the def will read: its name and every result line a rule can show. */
export function madeTexts(def: StudioModeDef): string[] {
  const out = [def.name];
  for (const g of def.rules) for (const nd of g.nodes) if (nd.kind === 'showResult' && typeof nd.params.text === 'string') out.push(nd.params.text);
  return out;
}

/** The def's texts through the screen: null when they pass, else what tripped it. */
export function madeTextProblem(def: StudioModeDef): string | null {
  for (const t of madeTexts(def)) { const r = screenShareText(t); if (!r.ok) return r.found; }
  return null;
}
