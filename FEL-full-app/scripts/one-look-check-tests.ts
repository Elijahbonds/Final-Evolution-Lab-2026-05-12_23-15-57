// lane/one-look: the look check (scripts/probes/one-look/check.mts) fails a frame that is known bad and passes one that is known good.
import { bakeOf, oneLookFaults, type FrameAudit } from './probes/one-look/check.mjs';

let pass = 0, fail = 0;
const ok = (n: string, c: boolean, x = ''): void => { c ? (pass++, console.log(`  ok   ${n}`)) : (fail++, console.log(`  FAIL ${n} ${x}`)); };

const good: FrameAudit = {
  modeId: 'tennis', tier: 'mobile', oneLook: { contacts: 9 }, body: 0.04, discs: 1,
  domes: [{ name: 'bk_dome', on: false, tex: '/backdrops/baked/beach.jpg', bake: 'beach' }, { name: 'nexus_sky', on: true, tex: '/backdrops/baked/stadium.jpg', bake: null, drawn: true }],
  sky: { share: 0.2 }, shadow: [{ size: 512, casters: 20 }], surfaces: [{ k: 'venue_ground | m', share: 0.6, plain: false }, { k: 'peg | m', share: 0.01, plain: true }],
};
ok('a frame that meets the standard has no fault', oneLookFaults(good).length === 0, oneLookFaults(good).join('; '));
const one = (n: string, a: Partial<FrameAudit>, re: RegExp): void => { const f = oneLookFaults({ ...good, ...a }); ok(n, f.length === 1 && re.test(f[0]), f.join('; ')); };
one('a mode outside the standard fails', { oneLook: null }, /outside the standard/);
one('a large plain surface fails', { surfaces: [{ k: 'wall | m', share: 0.09, plain: true }] }, /plain surface: wall/);
one('many small plain surfaces fail together', { surfaces: Array.from({ length: 5 }, (_, i) => ({ k: `w${i}`, share: 0.03, plain: true })) }, /together/);
one('an indoor roof over an outdoor court fails', { domes: [{ name: 'nexus_sky', on: true, tex: '/backdrops/baked/stadium.jpg', bake: null }] }, /wrong sky/);
one('a frame where nothing casts a shadow fails', { shadow: [{ size: 512, casters: 0 }] }, /no shadow/);
one('a body on a phone with nothing under it fails', { discs: 0 }, /contact shadow/);
ok('the roof is right indoors', oneLookFaults({ ...good, modeId: 'volleyball', place: 'gym', domes: [{ name: 'nexus_sky', on: true, tex: '/backdrops/baked/stadium.jpg', bake: null }] }).length === 0);
ok('a sky nobody sees is not judged', oneLookFaults({ ...good, sky: { share: 0.01 }, domes: [{ name: 'nexus_sky', on: true, tex: '/backdrops/baked/stadium.jpg', bake: null }] }).length === 0);
ok('the first four are inside the standard without the switch', !oneLookFaults({ ...good, modeId: 'dunk', oneLook: null }).some((f) => /outside/.test(f)));
ok('a bake is read from its url, then from its tag, else it is painted', bakeOf({ tex: 'x/baked/ocean.jpg', bake: 'beach' }) === 'ocean' && bakeOf({ tex: null, bake: 'beach' }) === 'beach' && bakeOf({ tex: null, bake: null }) === 'painted');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
