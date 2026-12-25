// Six people made only with the builder: each starts from a starting face, as a player would, then gets the builder's own skin marks, tattoos and colours.
//   npx tsx scripts/probes/builder-bar/people.ts <people.json> <plan.json>      people: for ../hero-closet/shots.mts (the real 1v1); plan: for ./shots.mts (close up)
import { writeFileSync } from 'node:fs';
import { defaultFace } from '../../../lib/closet/wearable-catalog';
import { emptyCreatorDoc, type CreatorSkin, type TattooArt } from '../../../lib/creator/look/doc';
import { START_FACES, wearFace } from '../../../lib/creator/look/faces';
import { newLayer } from '../../../lib/creator/look/paint';
import { sanitizeCreatorDoc } from '../../../lib/creator/look/sanitize';
import { withSkin } from '../../../lib/creator/look/skin';
import { TATTOO_PLACES, atPlace, tattooKind } from '../../../lib/creator/look/tattooPlaces';

const INK = ['#1A1D22'], COL = ['#1A1D22', '#B02A26', '#2F6B52'], KOI = ['#1A1D22', '#C9702A', '#23456B'];
interface P { face: string; her?: boolean; ink?: [TattooArt, string, string[]?][]; skin?: Partial<CreatorSkin>; kit: [string, string, string, string]; hair?: [string, string] }
const SIX: Record<string, P> = {
  one: { face: 'broadCalm', ink: [['sleeveGeo', 'armL'], ['crown', 'neckL']], kit: ['#F4F4F0', '#F4F4F0', '#F4F4F0', '#C8A24A'] },
  two: { face: 'copper', her: true, ink: [['swallow', 'chestBoth'], ['bandLeaf', 'bandForeR']], kit: ['#0E6B3C', '#0E6B3C', '#F4F4F0', '#F4F4F0'] },
  three: { face: 'softClear', ink: [['koi', 'foreL', KOI], ['sleeveWave', 'armR', KOI]], kit: ['#14284B', '#14284B', '#F4F4F0', '#E0662A'] },
  four: { face: 'cutHigh', her: true, ink: [['mandala', 'shoulderL'], ['lotus', 'foreR']], kit: ['#B0202A', '#B0202A', '#F4F4F0', '#FFD700'] },
  five: { face: 'proud', ink: [['sleeveRose', 'armL', COL], ['compass', 'foreR']], kit: ['#1A1D22', '#1A1D22', '#B0202A', '#F4F4F0'] },
  six: { face: 'patched', her: true, ink: [['bandKnot', 'bandArmL']], kit: ['#6A4A8C', '#6A4A8C', '#F4F4F0', '#F4F4F0'] },
};
const people: Record<string, unknown> = {}, looks: unknown[] = [];
for (const [name, p] of Object.entries(SIX)) {
  const start = START_FACES.find((f) => f.id === p.face)!, w = wearFace(defaultFace(), emptyCreatorDoc(), start, !!p.her); let doc = p.skin ? withSkin(w.doc, p.skin) : w.doc;
  for (const [art, place, colours] of p.ink ?? []) { const l = newLayer(doc.paint, 'tattoo', colours ?? INK, { art, ...atPlace(TATTOO_PLACES[tattooKind(art)].find((q) => q.id === place)!) }); if (l) doc = { ...doc, paint: [...doc.paint, l] }; }
  const [jersey, shorts, shoes, accent] = p.kit, body = p.her ? 'kit-female' : 'kit-male', face = { ...defaultFace(), ...w.face }, tank = { ...doc, clothes: [{ id: 'c1', kind: 'top', style: 'tank', colour: jersey }] };
  people[name] = { body, face, doc: sanitizeCreatorDoc(tank), palette: { jersey, shorts, shoes, accent }, jersey: { number: 0, name: '' } };
  looks.push({ name, look: { body, face, doc: tank, palette: { jersey, shorts, shoes, accent } }, cams: ['face', 'three', 'bust', 'armL', 'armR'], wait: 6000 });
}
writeFileSync(process.argv[2], JSON.stringify(people)); writeFileSync(process.argv[3], JSON.stringify({ studio: [], stage: [{ name: 'six', feel: { 'art.builderBar': 1 }, looks }] }));
