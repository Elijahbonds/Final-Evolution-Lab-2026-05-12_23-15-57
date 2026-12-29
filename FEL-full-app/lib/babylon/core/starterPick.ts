// starterPick — the clothes an account is born in were never picked (lane/cloth-bar, 2026-12-29; `closet.starterNoPick`, 0 as shipped: as before).
//
// WHY. The first read of a new account's closet writes the starter set into it (wearable-catalog.defaultEquipped: the Lab tee, the Court Shorts, the Flight trainers). "A Closet pick always wins" (owner,
// 2026-09-05) then took that set for a pick, so a signed-in player who never opened the Closet wore no uniform anywhere: no numbered jersey in 1v1, no football shirt, no gi. Guests and rivals did.
// WHAT. At 1, a slot that still holds its starter item counts as empty when a body is dressed in a mode that has a uniform of its own (sportKitDefaults.ts). Slot by slot: anything else wins as before,
// and so does a colour the player picked, which then tints the uniform. A colour nobody picked is the uniform's own, not the starter's (its tee is violet: so was the gi).
// NOT KNOWABLE. The Closet saves every slot, touched or not, so a player who chose the starter tee on purpose has the same row as one who only changed their hair. Both get the uniform.
// Read time only: nothing here is stored or sent. The Closet's own mirror names no mode and shows what is equipped.
import { defaultEquipped, getWearable } from '../../closet/wearable-catalog';
import { feel } from '../../feel-panel/feel';
import { isLockedMode } from '../scene/lookPolicy';
import { guestColours, SPORT_KIT_DEFAULTS } from './sportKitDefaults';
import type { PlayerIdentity } from './playerIdentity';

/** closet.starterNoPick: 1 = the starter clothes give way to a mode's uniform; 0 = as before (shipped: off until the owner has answered). */
export const STARTER_NO_PICK = 0;
/** The two dunk modes stay as they are, whatever the switch says; so do the locked modes (lookPolicy.ts: Karate Endless, the Physics Arena). */
export const STARTER_STAYS: ReadonlySet<string> = new Set(['dunk', 'dunkduel']);
/** Is it on in this mode? Only where the mode has a uniform of its own: the city, the Coast and the story have none. */
export function starterNoPickOn(modeId: string | null | undefined): boolean {
  return !!modeId && !isLockedMode(modeId) && !STARTER_STAYS.has(modeId) && Object.prototype.hasOwnProperty.call(SPORT_KIT_DEFAULTS, modeId) && feel('closet.starterNoPick', STARTER_NO_PICK) >= 0.5;
}

const SLOTS = [['tops', 'jersey'], ['shorts', 'shorts'], ['shoes', 'shoes']] as const;
/** What a guest's clothes are coloured where a mode names no colours of its own (playerIdentity's fallback). */
const PLAIN = { jersey: '#00E5FF', shorts: '#0b1220', shoes: '#A855F7' } as const;
const same = (a: string | null | undefined, b: string | null | undefined): boolean => !!a && !!b && a.toLowerCase() === b.toLowerCase();

/** The look to dress a body with in this mode: the player's own, less the starter clothes nobody picked. The very same object where nothing changes. Pure apart from the knobs. */
export function withoutStarter(id: PlayerIdentity, modeId: string | null | undefined): PlayerIdentity {
  if (!starterNoPickOn(modeId)) return id;
  const starter = defaultEquipped(), wardrobe = { ...id.wardrobe }, palette = { ...id.palette }, own = guestColours(modeId); let changed = false;
  for (const [slot, colour] of SLOTS) {
    const item = wardrobe[slot]; if (!item || item !== starter[slot]) continue;
    wardrobe[slot] = null; changed = true;
    const picked = !!id.creator?.colours?.[colour] || !same(palette[colour], getWearable(item)?.accent);
    if (!picked) palette[colour] = (colour === 'shoes' ? undefined : own?.[colour]) ?? PLAIN[colour];
  }
  return changed ? { ...id, wardrobe, palette } : id;
}
