// What the probe page is asked to wear for an outfit: the same fields the Closet hands its preview (components/closet-view.tsx).
import { accessoriesForEquipped, wornPartsForEquipped } from '@/lib/closet/wearableAccessories';
import { defaultEquipped, getWearable } from '@/lib/closet/wearable-catalog';
import { emptyCreatorDoc } from '@/lib/creator/look/doc';
import { wearOutfit, type OutfitLook } from '@/lib/outfits/wear';
import type { OutfitDef, OutfitPick } from '@/lib/outfits/types';

export const ALL_OWNED: ReadonlySet<string> = new Set(['top_bonds', 'shorts_glitch', 'shoes_evo', 'band_flow', 'acc_chain', 'acc_sleeve', 'cap_nexus']);
export function identityOf(look: OutfitLook): Record<string, unknown> {
  const e = look.equipped;
  const acc = (id: string | null | undefined, d: string): string => (id && getWearable(id)?.accent) || d;
  return {
    wardrobe: { tops: e.tops ?? null, shorts: e.shorts ?? null, shoes: e.shoes ?? null },
    palette: { jersey: acc(e.tops, '#00E5FF'), shorts: acc(e.shorts, '#0b1220'), shoes: acc(e.shoes, '#A855F7'), accent: '#00E5FF' },
    accessories: accessoriesForEquipped(e), wornParts: wornPartsForEquipped(e),
    creator: { ...emptyCreatorDoc(), clothes: [...look.clothes], parts: [...look.parts], colours: { ...look.colours } },
  };
}
export const bareLook = (): OutfitLook => ({ equipped: defaultEquipped(), clothes: [], parts: [], colours: {} });
export function lookFor(o: OutfitDef, body: 'male' | 'female' | 'scan', pick?: OutfitPick | null, swing = false): Record<string, unknown> {
  return identityOf(wearOutfit(bareLook(), o, body, ALL_OWNED, pick, swing));
}
/** A mesh that belongs to what is worn (not the body, face or hair): the outfit's cost is counted over these. */
export const isWornMesh = (name: string): boolean => /^(Cloth_|Tailored_|Kit_|KitSole|felPart|Part_|__felPart|creatorPart|Swing)/i.test(name) || /part/i.test(name) && !/^__felFace|^Body|^Hair/i.test(name);
