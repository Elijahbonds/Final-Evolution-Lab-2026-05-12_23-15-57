// lane/one-look: the automatic check of the one look (docs/ONE-LOOK.md). Takes what shots.mts wrote about a frozen frame and fails it.
//   npx tsx scripts/probes/one-look/check.mts <file.json> ...   (exit 1 when a frame fails)
import fs from 'node:fs';
import type { PlaceKind } from '../../../lib/babylon/scene/oneLookSky';
import * as skyNs from '../../../lib/babylon/scene/oneLookSky';
import * as polNs from '../../../lib/babylon/scene/lookPolicy';
const { BAKE_SHOWS, onePlace } = (skyNs as unknown as { default?: typeof skyNs }).default ?? skyNs;   // a .ts module read from an .mts one lands on `default`
const { FEL_LOOK_FIRST_WAVE } = (polNs as unknown as { default?: typeof polNs }).default ?? polNs;

export interface FrameAudit {
  modeId: string | null; place?: string | null; tier: string | null; oneLook: unknown; body: number; discs: number;
  domes: { name: string; on: boolean; tex: string | null; bake: string | null; drawn?: boolean }[];
  sky: { share: number }; shadow: { size: number; casters: number }[];
  surfaces: { k: string; share: number; plain: boolean; unlit?: boolean }[];
}
/** The most of the picture one plain surface may take, all of them together, and the least sky that is worth judging. */
export const PLAIN_ONE = 0.04, PLAIN_ALL = 0.1, SKY_SEEN = 0.02;

/** Pure: which photograph a dome shows, by its texture or the bake it was given. */
export const bakeOf = (d: { tex: string | null; bake: string | null }): string => /baked\/([a-z]+)/.exec(`${d.tex ?? ''} ${d.bake ?? ''}`)?.[1] ?? (d.bake && d.bake in BAKE_SHOWS ? d.bake : 'painted');

/** Pure: everything wrong with a frame, in words; [] = it meets the standard. */
export function oneLookFaults(a: FrameAudit): string[] {
  const out: string[] = [], id = a.modeId ?? '';
  if (!a.oneLook && !FEL_LOOK_FIRST_WAVE.has(id)) out.push(`outside the standard: ${id || 'no mode'} does not take the one look`);
  const plain = a.surfaces.filter((s) => s.plain), sum = plain.reduce((n, s) => n + s.share, 0);
  for (const s of plain) if (s.share >= PLAIN_ONE) out.push(`plain surface: ${s.k} is ${Math.round(s.share * 100)} % of the picture`);
  if (sum >= PLAIN_ALL) out.push(`plain surfaces: ${Math.round(sum * 100)} % of the picture together`);
  const want: PlaceKind = onePlace(id, a.place).kind;
  if (a.sky.share >= SKY_SEEN) for (const d of a.domes.filter((x) => x.on && !x.drawn).slice(0, 1)) {
    const has = BAKE_SHOWS[bakeOf(d)];
    if (has && (want === 'indoor' || want === 'studio') !== (has === 'indoor')) out.push(`wrong sky: ${d.name} shows ${has} (${bakeOf(d)}) and the place is ${want}`);
  }
  if (!a.shadow.some((s) => s.casters > 0)) out.push('no shadow: nothing casts one');
  if (a.tier === 'mobile' && a.body > 0 && !a.discs) out.push('no contact shadow under the bodies');
  return out;
}

if (process.argv[1]?.endsWith('check.mts')) {
  const files = process.argv.slice(2); let bad = 0;
  if (!files.length) { console.error('usage: check.mts <shots json> ...'); process.exit(2); }
  for (const f of files) {
    const faults = oneLookFaults(JSON.parse(fs.readFileSync(f, 'utf8')) as FrameAudit);
    if (faults.length) bad++;
    console.log(`${faults.length ? 'FAIL' : 'PASS'} ${f.split('/').pop()}${faults.map((x) => `\n     ${x}`).join('')}`);
  }
  process.exit(bad ? 1 : 0);
}
