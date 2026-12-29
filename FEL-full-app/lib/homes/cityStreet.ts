/**
 * HOMES AND BUILDINGS: the first street made of templates (lane/homes-cities), in Stormside, round the corner from your own gate: city
 * piece (8, 12). Five fronts look north onto the street your plot stands on, the apartments west; one placeholder block stays behind
 * them. Each building is also one plain box in the city's far mesh, a hand's width inside its real walls: its solid, and its shape from
 * far away, so nothing extra is drawn at a distance. Pure.
 */
import type { Building } from '@/lib/adventure/city/cityBlocks';
import type { Turn } from './doc';
import { BUILDING_TEMPLATES, type BuildingTemplate } from './cityTemplates';
import { PAINTS } from './lists';
import { STREET_SITES, type StreetSite } from './streetSites';

export interface StreetBuilding extends BuildingTemplate { spot: string; x: number; z: number; t: Turn }
/** Every building of the street, where its document's middle stands. */
export const STREET: readonly StreetBuilding[] = STREET_SITES.map((s) => ({ ...BUILDING_TEMPLATES.find((t) => t.id === s.template)!, spot: s.spot, x: s.x, z: s.z, t: s.t }));
export const streetBuilding = (spot: string | null | undefined): StreetBuilding | undefined => (spot ? STREET.find((b) => b.spot === spot || spot === `room.${b.spot}.out`) : undefined);

/** The boxes the far mesh draws and the city's ground stands on: a block's, or the whole street's. */
export function streetBoxes(sites: readonly StreetSite[] = STREET_SITES): Building[] {
  return sites.map((s) => {
    const t = BUILDING_TEMPLATES.find((q) => q.id === s.template)!, d = t.make(), wall = d.parts.find((p) => p.p === 'wall' && p.c[1] > 0) ?? d.parts.find((p) => p.p === 'wall')!;
    return { id: `street.${s.template}`, minX: s.minX + 0.06, maxX: s.maxX - 0.06, minZ: s.minZ + 0.06, maxZ: s.maxZ - 0.06, h: s.h, wall: PAINTS[wall.col].hex, roof: '#6E6A66', windows: false };
  });
}
