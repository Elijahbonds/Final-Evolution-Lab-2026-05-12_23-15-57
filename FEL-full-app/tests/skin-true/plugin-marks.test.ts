// The engine names a shader by its defines, and of a material's plugins it adds the mark of the one added LAST only. A plugin without a define of its own can so hand its shader to a material that does not
// have it; if it also has uniforms, that material's buffer is too small and it is not drawn (a light opponent beside a deep one in 3v3, a rock beside a tree in Stonerise; 2026-12-30).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { expect, it } from 'vitest';

/** No mark, and why that is safe today (looked at in nine running modes with scripts/probes/skin-true/shared.mjs). A plugin that joins this list has to be looked at the same way. */
const SAFE: Readonly<Record<string, string>> = {
  'lib/babylon/creator/hair/fineShade.ts': 'on the fine hair alone, whose lighting is one-sided: no other hair has its defines',
  'lib/babylon/scene/envScale.ts': 'on the grass’s and the horizon’s own materials; nothing is added after it',
  'lib/babylon/scene/phase5SkyHaze.ts': 'no uniforms: nothing can vanish; look.p5SkyHaze ships 0',
  'lib/babylon/visual/phase5CourtSurfaces.ts': 'no uniforms: nothing can vanish; look.p5CourtSurfaces ships 0',
};
const files = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = `${d}/${f}`; return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) ? [p] : []; });

it('every material plugin marks its shader with a define of its own, or is on the list with a reason', () => {
  const all = files('lib').filter((p) => /extends MaterialPluginBase/.test(readFileSync(p, 'utf8'))), bare = all.filter((p) => !/\bprepareDefines(BeforeAttributes)?\(/.test(readFileSync(p, 'utf8')));
  expect(all.length).toBeGreaterThan(25); expect(bare.sort()).toEqual(Object.keys(SAFE).sort());
});
