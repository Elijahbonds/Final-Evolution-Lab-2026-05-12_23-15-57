// lane/homes-cities: buildings in Nexus: on the shelf, in the document, through the export and back, off the play, live-swapped, and a home of your own.
import { describe, expect, it } from 'vitest';
import { aiCatalog, aiCatalogItem, catalog, catalogIdOf, catalogItem, instantiate, proxyBox } from './catalog';
import { newProject, newVenue, parseProject, sanitizeObject, serializeProject, type StudioObject } from './doc';
import { BUILDINGS_MAX, exportVenue, sanitizeVenueExport } from './exportVenue';
import { buildingFootprint, exportFootprints } from './publishGate';
import { buildingDoc } from './buildingLayer';
import { changedLayers } from './viewport';
import { livePlan } from './playHere';
import { ownHomeItem } from './ownHome';
import { HOMES_NEXUS } from '../homes/knobs';
import { groupCatalog, shelfItems } from '@/components/nexus-studio/asset-browser';
import { treeGroups } from '@/components/nexus-studio/scene-tree';
import { ALL_TEMPLATES } from '../homes/allTemplates';
import { starterHome } from '../homes/templates';
import { storeHome, HOMES_KEY } from '../homes/save';
import { PARTS } from '../homes/catalog';
import { Layer } from '../homes/build';

const venue = (...objects: StudioObject[]) => ({ ...newVenue('Street', { spec: 'onevone', target: 'onevone' }), objects });
const at = (id: string, p: [number, number, number] = [30, 0, 0], ry = 0) => instantiate(catalogItem(id)!, p, ry);

describe('the Buildings shelf', () => {
  it('has every city template and every finished home, after the shared systems, each as big as it stands', () => {
    const shelf = groupCatalog(catalog(), '').find((g) => g.group === 'Buildings')!; expect(shelf.items.map((i) => i.id)).toEqual(ALL_TEMPLATES.map((t) => `building:${t.id}`));
    expect(catalogItem('building:flats')!.size[1]).toBeGreaterThan(12); expect(catalogItem('building:store')!.size).toEqual([10, expect.any(Number), 12]);
    for (const t of ALL_TEMPLATES) { const o = at(`building:${t.id}`); expect(catalogIdOf(o)).toBe(`building:${t.id}`); expect(proxyBox(o).size).toEqual(catalogItem(`building:${t.id}`)!.size); }
    expect(new Set(ALL_TEMPLATES.map((t) => t.id)).size).toBe(ALL_TEMPLATES.length);
  });
  it('is not there while homes.nexus is 0 (it ships 0); a project that holds one still reads', () => {
    expect(HOMES_NEXUS).toBe(0); expect(shelfItems(false, null).some((c) => c.group === 'Buildings')).toBe(false); expect(shelfItems(false, null).length).toBe(catalog().length - ALL_TEMPLATES.length); expect(shelfItems(true, null)).toEqual(catalog());
  });
  it('the AI builder and the Hub do not know them yet: their list is as it was', () => { expect(aiCatalog().some((c) => c.id.startsWith('building:'))).toBe(false); expect(aiCatalogItem('building:cafe')).toBeNull(); expect(catalogItem('building:cafe')).not.toBeNull(); });
  it('a home you built is on it once this device keeps one, whole', () => {
    const m = new Map<string, string>(), s = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } };
    expect(ownHomeItem(s)).toBeNull(); expect(ownHomeItem(null)).toBeNull();
    storeHome({ v: 1, home: { ...starterHome(), trim: 9 }, spare: null, rev: 1 }, s); expect(m.has(HOMES_KEY)).toBe(true);
    const i = ownHomeItem(s)!; expect(i.label).toBe('Your home: Lantern Cottage');
    const o = sanitizeObject(JSON.parse(JSON.stringify(instantiate(i, [0, 0, 0]))), new Set()); expect(o?.type === 'building' && o.doc?.trim).toBe(9);
  });
});
describe('a building in a venue', () => {
  it('survives the document, junk does not, and an older project reads as before', () => {
    const o = { ...at('building:cafe'), wall: 4, trim: 1, roof: 2 } as StudioObject, p = newProject('P', venue(o)), back = parseProject(serializeProject(p));
    expect(back.ok && back.project.venues[0].objects).toEqual([o]);
    const bad = (x: object) => sanitizeObject({ type: 'building', id: 'b', name: 'b', t: {}, ...x }, new Set());
    expect(bad({ template: 'nope' })).toBeNull(); expect(bad({})).toBeNull(); expect(bad({ template: 'constructor' })).toBeNull();
    expect(bad({ template: 'cafe', wall: 999, trim: 'red', roof: -1, doc: { kind: 'x' } })).toMatchObject({ template: 'cafe' }); expect(Object.keys(bad({ template: 'cafe', wall: 999, trim: 'red' })!)).not.toContain('wall');
    expect('buildings' in exportVenue(venue())).toBe(false);
  });
  it('the export says it all, reads back the same, and is capped', () => {
    const e = exportVenue(venue({ ...at('building:store', [40, 0, 5], 0.4), wall: 3 } as StudioObject)); expect(e.buildings).toEqual([{ template: 'store', at: [40, 0, 5], yaw: 0.4, scale: 1, wall: 3 }]);
    expect(sanitizeVenueExport(JSON.parse(JSON.stringify(e)))).toEqual(e);
    const many = sanitizeVenueExport({ ...e, buildings: Array.from({ length: 90 }, () => ({ template: 'store', at: [0, 0, 0] })) }); expect(many?.buildings?.length).toBe(BUILDINGS_MAX);
    expect('buildings' in sanitizeVenueExport({ ...e, buildings: [{ template: 'x' }] })!).toBe(false);
  });
  it('its colours are its walls, frames and roof; its door keeps its own', () => {
    const d = buildingDoc({ template: 'cottage', wall: 11, trim: 2, roof: 5 })!, walls = d.parts.filter((p) => PARTS[p.p].group === 'wall');
    expect(walls.filter((p) => p.p !== 'wall_door').every((p) => p.col === 11)).toBe(true); expect(walls.find((p) => p.p === 'wall_door')!.col).toBe(14); expect(d.trim).toBe(2); expect(d.roofs.every((r) => r.col === 5)).toBe(true);
    expect(buildingDoc({ template: 'cottage' })).toEqual(starterHome()); expect(buildingDoc({ template: 'gone' })).toBeNull();
  });
  it('its whole plot counts for the publish check, turned with it', () => {
    const f = buildingFootprint({ template: 'store', at: [100, 0, 0], yaw: Math.PI / 2, scale: 1 }), xs = f.map((p) => p[0]), zs = f.map((p) => p[1]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(12); expect(Math.max(...zs) - Math.min(...zs)).toBeCloseTo(10);
    expect(exportFootprints(exportVenue(venue(at('building:store')))).filter((p) => p.what === 'building').length).toBe(f.length);
  });
  it('an edit re-draws only the buildings, in the editor and in a running round, and the tree lists them', () => {
    const a = exportVenue(venue()), b = exportVenue(venue(at('building:gym')));
    expect([...changedLayers(a, b)!]).toEqual(['buildings']); expect(livePlan(a, b)).toMatchObject({ swap: ['buildings'], restart: null }); expect([...changedLayers(b, b)!]).toEqual([]);
    expect(treeGroups([at('building:gym')])[0].label).toBe('Buildings');
  });
  it('a layer placed at any turn keeps its shape', () => {
    const o = new Layer(); o.pos = [1, 2, 0]; o.nrm = [1, 0, 0]; o.uv = [0, 0]; o.col = [1, 1, 1, 1]; o.idx = [0, 0, 0];
    const t = new Layer(); t.place(o, [10, 0, 0], Math.PI / 2, 2);
    expect(t.pos.map((v) => Math.round(v * 1000) / 1000 + 0)).toEqual([10, 4, -2]); expect(t.nrm[2]).toBeCloseTo(-1);
  });
});
