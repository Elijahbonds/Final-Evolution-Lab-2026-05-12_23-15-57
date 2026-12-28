// heroMapCap: a finished player's computer maps go up smaller where nobody can read them, and only those.
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { capHeroMaps, HERO_MAP_MAX, heroMapMax } from './heroMapCap';

const ROOT = 'public/models/players';
/** every finished body's computer files: they all come from one builder, and a new one is held here as it lands */
const FILES = readdirSync(ROOT).filter((d) => d.endsWith('-one')).flatMap((d) => [`${d}/${d}.glb`, `${d}/${d}.rig.glb`]).filter((f) => existsSync(`${ROOT}/${f}`));
type Json = { images: { bufferView: number }[]; textures: { source?: number; extensions?: Record<string, { source: number }> }[]; materials: { name: string; normalTexture?: { index: number }; pbrMetallicRoughness?: { baseColorTexture?: { index: number }; metallicRoughnessTexture?: { index: number } } }[] };
/** what each image of the file is: "<material family>:<colour | normal | orm>" */
function uses(file: string): Map<number, Set<string>> {
  const b = readFileSync(`public/models/players/${file}`), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')) as Json, out = new Map<number, Set<string>>();
  for (const m of j.materials) for (const [k, t] of [['colour', m.pbrMetallicRoughness?.baseColorTexture], ['orm', m.pbrMetallicRoughness?.metallicRoughnessTexture], ['normal', m.normalTexture]] as const) {
    if (!t) continue; const x = j.textures[t.index], i = x.source ?? Object.values(x.extensions ?? {})[0].source, n = m.name === 'skin.face' || m.name === 'hair.brows' ? m.name : m.name.split('.')[0];
    (out.get(i) ?? out.set(i, new Set()).get(i)!).add(`${n}:${k}`);
  }
  return out;
}
describe('heroMapCap', () => {
  it.each(FILES)('%s: every number in the list is the map it says, and the face, the jersey and the relief stay whole', (file) => {
    const u = uses(file); for (const [i, r] of Object.entries(HERO_MAP_MAX)) expect([...(u.get(Number(i)) ?? [])], `image ${i}`).toContain(r.is);
    const at = (what: string): number => [...u].find(([, s]) => s.has(what))![0], url = (what: string): string => `data:/models/players/${file}#image${at(what)}`;
    for (const what of ['skin.face:colour', 'skin.face:normal', 'jersey:colour', 'jersey:normal', 'skin:normal', 'shoes:colour']) expect(heroMapMax(url(what), false), what).toBe(Infinity);
    for (const what of ['hair:colour', 'hair:normal', 'skin.face:orm', 'skin:orm', 'jersey:orm', 'skin:colour']) expect(heroMapMax(url(what), false), what).toBe(1024);
    // another haircut: the made face and hair are small, the jersey is not
    expect(['skin.face:colour', 'skin.face:normal', 'hair:colour', 'jersey:colour'].map((w) => heroMapMax(url(w), true))).toEqual([1024, 512, 256, Infinity]);
  });
  it('touches nothing else: a phone’s file, another body, the clean face', () => {
    for (const u of ['data:/models/players/hero-one/hero-one.mobile.glb#image3', 'data:/models/rivals/ace.glb#image3', '/models/players/hero-one/hero_one.clean.webp', '/models/players/hero-one/hero_one.clean_n.webp', '', null]) expect(heroMapMax(u, true), String(u)).toBe(Infinity);
    expect(heroMapMax('/models/players/cast-one/cast_one.clean_orm.webp', false)).toBe(1024);
  });
  it('the limit is there while the map goes up and gone after; asked twice it is one wrapper', () => {
    const caps = { maxTextureSize: 16384 }, seen: number[] = [], e = { getCaps: () => caps, _prepareWebGLTexture(_t: { url?: string }) { seen.push(caps.maxTextureSize); } };
    capHeroMaps(e, false); const w = e._prepareWebGLTexture; e._prepareWebGLTexture({ url: 'data:/models/players/hero-one/hero-one.glb#image6' }); capHeroMaps(e, true); expect(e._prepareWebGLTexture).toBe(w);
    e._prepareWebGLTexture({ url: 'data:/models/players/hero-one/hero-one.glb#image6' }); e._prepareWebGLTexture({ url: '/sky.jpg' }); expect([seen, caps.maxTextureSize]).toEqual([[16384, 512, 16384], 16384]);
  });
});
