/** HOMES AND BUILDINGS: every template by one id (lane/homes-cities): the city's kinds and the finished homes. What Nexus's shelf and a placed building read. Pure. */
import type { BuildDoc } from './doc';
import { BUILDING_TEMPLATES } from './cityTemplates';
import { MORE_TEMPLATES } from './moreTemplates';
import { HOME_TEMPLATES } from './templates';

export interface AnyTemplate { id: string; name: string; kind: 'city' | 'home'; make(): BuildDoc }
export const ALL_TEMPLATES: readonly AnyTemplate[] = [
  ...BUILDING_TEMPLATES.map((t) => ({ id: t.id, name: t.name, kind: 'city' as const, make: t.make })),
  ...HOME_TEMPLATES.map((t) => ({ id: t.id, name: t.name, kind: 'home' as const, make: t.make })),
  ...MORE_TEMPLATES.map((t) => ({ id: t.id, name: t.name, kind: 'city' as const, make: t.make })),
];
const byId = new Map(ALL_TEMPLATES.map((t) => [t.id, t]));
export const anyTemplate = (id: string | null | undefined): AnyTemplate | undefined => (id ? byId.get(id) : undefined);
