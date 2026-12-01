/**
 * WHO LIVES IN THE SANCTUARY, slice 1 (lane/sanctuary; docs/SANCTUARY-PLAN.md §3.1).
 *
 *   the partner   the Adventure save's own (a creature or a character); a player without one walks with the Coast's loaned default
 *                 creature, which is never written to the save (lib/adventure/coast/zonePartner.ts zonePartner, the yard's rule)
 *   residents     the Evolution Garden species you did not pick, as hatchlings, so the garden is never empty
 *                 (sanctuary.residentsOn; `assumption:` flagged in the plan, the owner's question 3)
 *   visitors      each Coast creature you have MET (the creature log's level 2) comes to visit (the owner's 2026-11-17 "one partner
 *                 plus a creature log (befriend; later phases)")
 *
 * Names: the partner's own; a resident's is its species' first stage label (the Garden's [TUNE] placeholders); a visitor's is the
 * Coast's [PLACEHOLDER] name. No new names are invented here.
 *
 * Pure: no Babylon.
 */

import type { AdventureSave, Element, PartnerDef } from '@/lib/babylon/adventure/contracts';
import { ADVENTURE_SPECIES_IDS, ADVENTURE_SPECIES_TABLE } from '@/lib/babylon/adventure/partner/species';
import { SPECIES } from '@/lib/babylon/core/EvolutionGarden';
import { ZONE_CREATURES } from '@/lib/adventure/coast/zoneCreatures';
import { readLog } from '@/lib/adventure/coast/creatureLog';
import type { Circle } from './layout';

/** The body's silhouette (lib/sanctuary/body.ts): a four-legged pup, a two-legged strider, a round sprout, or a person. */
export type Shape = 'quad' | 'strider' | 'round' | 'person';
export type DwellerKind = 'partner' | 'resident' | 'visitor';

export interface Dweller {
  id: string;
  kind: DwellerKind;
  name: string;
  shape: Shape;
  element: Element;
  stage: number;
  /** The Garden species (a creature partner or a resident), else null. */
  speciesId: string | null;
  home: Circle;
  /** Walking and running speeds (m/s). [TUNE] */
  walk: number;
  run: number;
  /** A fixed seed for its wander (no Math.random). */
  seed: number;
}

export const SPECIES_SHAPE: Readonly<Record<string, Shape>> = { cinderpup: 'quad', strideraptor: 'strider', gardenite: 'round' };
const SHAPE_SPEED: Readonly<Record<Shape, { walk: number; run: number }>> = {
  quad: { walk: 1.3, run: 4.2 }, strider: { walk: 1.5, run: 4.8 }, round: { walk: 0.9, run: 3.0 }, person: { walk: 1.4, run: 4.5 },
};

/** Homes in the garden: the sand pit, the court, the pond's bank, the climb wall's foot, the plaza. */
export const HOMES: Readonly<Record<string, Circle>> = {
  plaza: { x: 0, z: 2, r: 9 }, sand: { x: -18, z: -2, r: 7 }, court: { x: -19, z: 17, r: 7 }, pond: { x: 15, z: 13, r: 11 },
  climb: { x: 15, z: -6, r: 6 }, shelter: { x: 0, z: -14, r: 6 },
};
const SPECIES_HOME: Readonly<Record<string, string>> = { cinderpup: 'sand', strideraptor: 'court', gardenite: 'pond' };
/** A Coast creature's garden body and home. */
export const VISITOR_LOOK: Readonly<Record<string, { shape: Shape; home: string }>> = {
  shellhopper: { shape: 'round', home: 'pond' }, embergull: { shape: 'strider', home: 'climb' },
  palmglider: { shape: 'strider', home: 'court' }, reefstone: { shape: 'quad', home: 'sand' },
};

export const PARTNER_DWELLER_ID = 'partner';

function speciesFirstLabel(id: string): string {
  return SPECIES.find((s) => s.id === id)?.stages[0] ?? id;
}

export function partnerDweller(def: PartnerDef): Dweller {
  const shape: Shape = def.kind === 'creature' && def.creature ? SPECIES_SHAPE[def.creature.speciesId] ?? 'quad' : 'person';
  const sp = SHAPE_SPEED[shape];
  return {
    id: PARTNER_DWELLER_ID, kind: 'partner', name: def.name, shape, element: def.element, stage: def.creature?.stage ?? 0,
    speciesId: def.creature?.speciesId ?? null, home: HOMES.plaza, walk: sp.walk, run: sp.run, seed: 11,
  };
}

/** Everyone in the garden for this save: the partner first, then the residents, then the visitors. */
export function gardenRoster(partner: PartnerDef | null, save: Pick<AdventureSave, 'story'>, o: { residents: boolean }): Dweller[] {
  const out: Dweller[] = [];
  if (partner) out.push(partnerDweller(partner));
  if (o.residents) {
    const mine = partner?.kind === 'creature' ? partner.creature?.speciesId : null;
    ADVENTURE_SPECIES_IDS.filter((id) => id !== mine).forEach((id, i) => {
      const shape = SPECIES_SHAPE[id] ?? 'quad', sp = SHAPE_SPEED[shape];
      out.push({
        id: `res.${id}`, kind: 'resident', name: speciesFirstLabel(id), shape, element: ADVENTURE_SPECIES_TABLE[id].element, stage: 0,
        speciesId: id, home: HOMES[SPECIES_HOME[id] ?? 'plaza'], walk: sp.walk, run: sp.run, seed: 101 + i * 31,
      });
    });
  }
  const met = new Set(readLog(save).filter((e) => e.level === 2).map((e) => e.id));
  ZONE_CREATURES.filter((c) => met.has(c.id)).forEach((c, i) => {
    const look = VISITOR_LOOK[c.id] ?? { shape: 'quad' as Shape, home: 'plaza' }, sp = SHAPE_SPEED[look.shape];
    out.push({
      id: `vis.${c.id}`, kind: 'visitor', name: c.name, shape: look.shape, element: c.element, stage: c.stage, speciesId: null,
      home: HOMES[look.home], walk: sp.walk, run: sp.run, seed: 301 + i * 37,
    });
  });
  return out;
}
