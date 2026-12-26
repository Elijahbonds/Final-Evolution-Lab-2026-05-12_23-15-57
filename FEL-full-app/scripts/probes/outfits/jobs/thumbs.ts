// THE CLOSET'S OUTFIT PICTURES: every offered outfit on the male and the female body, on the Closet's own stage with the fabric
// light, written as the static images the cards show (public/outfits/thumbs/<id>-<body>.webp, 480×640, shown at 240×320).
// Re-run after an outfit's pieces, colours or art change; scripts/outfit-tests.ts fails when a card has no picture.
//   JOB=thumbs npx tsx scripts/probes/outfits/rig.mts          (DEST=<dir> writes somewhere else; ONLY=id,id)
import fs from 'node:fs';
import path from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import type { Ctx } from '../ctx';
import { OUTFITS } from '@/lib/outfits/registry';
import { fitFor } from '@/lib/outfits/wear';
import { lookFor } from '../look';
export async function run(c: Ctx): Promise<unknown> {
  const dest = process.env.DEST ?? path.resolve('public/outfits/thumbs');
  const only = (process.env.ONLY ?? '').split(',').filter(Boolean);
  fs.mkdirSync(dest, { recursive: true });
  const out: Record<string, number> = {};
  for (const body of ['male', 'female'] as const) {
    const page = await c.open({ w: 480, h: 640, feel: { 'closet.stageV2': 1 } });
    await c.of(page, 'load', body === 'male' ? 'kit-male' : 'kit-female');
    for (const o of OUTFITS) {
      if (!o.offered || (only.length && !only.includes(o.id)) || fitFor(o, body).kind === 'finished') continue;
      await c.of(page, 'wear', lookFor(o, body));
      await c.of(page, 'view', -22, 'full', 0.86);
      const f = path.join(dest, `${o.id}-${body}.webp`);
      await sharp(await c.shot(page)).flatten({ background: '#0b0d12' }).webp({ quality: 82 }).toFile(f);
      out[`${o.id}-${body}`] = fs.statSync(f).size; console.log(f, out[`${o.id}-${body}`]);
    }
    await page.context().close();
  }
  return out;
}
