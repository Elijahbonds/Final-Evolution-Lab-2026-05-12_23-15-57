// lane/art-on: which files of public/models/candidates can a kit body still ask for with the switches as they ship? It walks the load functions themselves
// (heroBody's files for every sex and tier -> CharacterLibrary.loadHero's order: face, silhouette, fabric, sculpt; the standard-frame branch; every fallback).
// Reads only. npx tsx scripts/probes/art-on/files.mts
import { readdirSync, statSync } from 'node:fs';
const def = <T,>(m: T): T => ((m as { default?: T }).default ?? m);
const { faceMorphLoadUrl, faceFarLodUrl } = def(await import('../../../lib/babylon/core/faceMorphSwitch'));
const { kitOfSilhouetteCopy } = def(await import('../../../lib/babylon/core/heightSilhouetteSwitch'));
const { fabricLoadUrl, withoutFabric } = def(await import('../../../lib/babylon/core/clothingFabricSwitch'));
const { anatomicalSculptLoadUrl, withoutAnatomicalSculpt } = def(await import('../../../lib/babylon/core/anatomicalSculptSwitch'));
const { closetFaceMorphs } = { closetFaceMorphs: def(await import('../../../lib/babylon/core/faceMorphSwitch')).faceMorphsOn() };
const D = '/models/candidates/', base = ['male', 'female'].flatMap((s) => ['', '.mobile', '.mobile-ktx2', '.lod1', '.lod2', '.lod3'].map((t) => `${D}fel-kit-${s}${t}.glb`));
const first = new Set<string>(), spare = new Set<string>();
for (const picked of base) for (const face of closetFaceMorphs ? [true, false] : [false]) {
  const tiered = faceMorphLoadUrl(picked, face); first.add(tiered); const far = faceFarLodUrl(tiered); if (far) first.add(far);
  const sil = kitOfSilhouetteCopy(withoutFabric(withoutAnatomicalSculpt(tiered)));
  if (sil) { first.add(anatomicalSculptLoadUrl(fabricLoadUrl(sil))); spare.add(sil); }   // ranked and hoops: the body without the silhouette
  for (const f of [picked, withoutFabric(withoutAnatomicalSculpt(tiered))]) spare.add(f);
}
const all = readdirSync('public' + D).filter((f) => f.startsWith('fel-kit-') && f.endsWith('.glb')), mb = (l: string[]) => (l.reduce((a, f) => a + statSync('public' + D + f).size, 0) / 1e6).toFixed(0);
const a = all.filter((f) => first.has(D + f)), b = all.filter((f) => !first.has(D + f) && spare.has(D + f)), c = all.filter((f) => !first.has(D + f) && !spare.has(D + f));
for (const u of first) if (!all.includes(u.slice(D.length))) console.log('ASKED FOR, NOT THERE:', u);
const show = (t: string, l: string[]) => console.log(`${t}: ${l.length} files, ${mb(l)} MB\n  ${l.map((f) => `${f.replace('fel-kit-', '').replace('.glb', '')} ${mb([f])}`).join(', ')}`);
show('asked for first', a); show('only when another file fails', b); show('never', c);
const kind = (re: RegExp) => { const l = c.filter((f) => re.test(f)); return `${l.length} files ${mb(l)} MB`; };
console.log('of the never list: rerig trials', kind(/rerig/), '| fabric', kind(/^(?!.*rerig).*fabric/), '| sculpt', kind(/sculpt/));
