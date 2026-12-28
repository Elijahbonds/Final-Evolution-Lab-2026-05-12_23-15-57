// What each piece of a built outfit costs: the set is worn with one piece left out at a time (TIER picks the tier).
//   JOB=pieces ONLY=<outfitId> [BODY=male] [TIER=mobile] OUT=<dir> npx tsx scripts/probes/outfits/rig.mts
import type { Ctx } from '../ctx';
import { getOutfit } from '@/lib/outfits/registry';
import { wearOutfit } from '@/lib/outfits/wear';
import { ALL_OWNED, bareLook, identityOf, isWornMesh } from '../look';
export async function run(c: Ctx): Promise<unknown> {
  const o = getOutfit(process.env.ONLY ?? 'adventurer_first')!, body = (process.env.BODY ?? 'male') as 'male' | 'female';
  const page = await c.open({ w: 300, h: 450 });
  await c.of(page, 'load', body === 'male' ? 'kit-male' : 'kit-female');
  const look = wearOutfit(bareLook(), o, body, ALL_OWNED, null, false);
  const res: Record<string, number> = {};
  for (let skip = -1; skip < look.clothes.length; skip++) {
    await c.of(page, 'wear', identityOf({ ...look, clothes: look.clothes.filter((_, i) => i !== skip) }));
    const s = await c.of<{ meshes: Record<string, number> }>(page, 'stats');
    const tris = Object.entries(s.meshes).filter(([n]) => isWornMesh(n)).reduce((a, [, t]) => a + t, 0);
    const name = skip < 0 ? 'whole set' : `without ${look.clothes[skip].kind}/${look.clothes[skip].style}`;
    res[name] = tris; console.log(name, tris);
  }
  return res;
}
