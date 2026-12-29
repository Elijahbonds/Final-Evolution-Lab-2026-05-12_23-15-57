// YOUR HOME IN NEXUS (lane/homes-cities): the home this device keeps (lib/homes/save), as one item on the Buildings shelf. Null when no home was
// ever saved here. It is a copy: editing it in a venue never changes the home, and the home's own rules read it again on the way in.

import { HOMES_KEY, homeStorage, loadHome, type HomeStore } from '../homes/save';
import { buildName } from '../homes/doc';
import { buildingSize, type CatalogItem } from './catalog';

export const OWN_HOME_ID = 'building:own';
export function ownHomeItem(store: HomeStore | null = homeStorage()): CatalogItem | null {
  try { if (!store?.getItem(HOMES_KEY)) return null; } catch { return null; }
  const doc = loadHome(store).home, name = `Your home: ${buildName(doc)}`;
  return { id: OWN_HOME_ID, label: name, group: 'Buildings', source: 'The home you built in the city', proto: { type: 'building', template: doc.template, name, doc }, size: buildingSize(doc) };
}
