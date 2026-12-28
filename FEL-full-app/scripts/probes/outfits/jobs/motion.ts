// MOTION FILMSTRIPS for the outfits that have swinging pieces (closet.outfitSwing): idle, run, jump and dunk, five frames each a sixth
// of a second apart, from the side the pieces hang on. The body plays its clips in place on the stage, so the pieces answer the
// hips' own bounce and turn, not a sprint across a court: this shows whether a piece passes through the body, not how it trails.
// With CLIP=1 it also counts, per frame, the swinging pieces' pixels hidden behind the body (drawn alone vs drawn with the body).
//   JOB=motion OUT=<dir> [ONLY=id] [BODY=male|female] npx tsx scripts/probes/outfits/rig.mts
import path from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import type { Ctx } from '../ctx';
import { OUTFITS } from '@/lib/outfits/registry';
import { lookFor } from '../look';
const W = 300, H = 450, CLIPS = ['idle_stand', 'run', 'jumpshot', 'dunk_finish_tomahawk'], FRAMES = 5;
const YAW: Record<string, number> = { adventurer_first: 150, fighter_first: -35 };
export async function run(c: Ctx): Promise<unknown> {
  const only = (process.env.ONLY ?? '').split(',').filter(Boolean), body = (process.env.BODY ?? 'male') as 'male' | 'female';
  const res: Record<string, unknown> = {};
  const page = await c.open({ w: W, h: H });
  await c.of(page, 'load', body === 'male' ? 'kit-male' : 'kit-female');
  for (const o of OUTFITS) {
    const fit = o.fits[body];
    if (!fit || fit.kind !== 'built' || !fit.swing?.length || (only.length && !only.includes(o.id))) continue;
    await c.of(page, 'wear', lookFor(o, body, null, true));
    await c.of(page, 'view', YAW[o.id] ?? 150, 'full', 0.8);
    const tiles: Buffer[] = []; const hidden: Record<string, number[]> = {};
    for (const clip of CLIPS) {
      if (!(await c.of<boolean>(page, 'run', clip, 24))) { console.log(o.id, 'no clip', clip); continue; }
      hidden[clip] = [];
      for (let i = 0; i < FRAMES; i++) {
        await c.of(page, 'step', 5);
        tiles.push(await c.shot(page));
        hidden[clip].push(await c.of<number>(page, 'swingHidden'));
      }
    }
    res[o.id] = hidden; console.log(o.id, JSON.stringify(hidden));
    const rows = tiles.length / FRAMES;
    await sharp({ create: { width: W * FRAMES, height: H * rows, channels: 3, background: '#0b0d12' } })
      .composite(tiles.map((t, i) => ({ input: t, left: (i % FRAMES) * W, top: Math.floor(i / FRAMES) * H }))).jpeg({ quality: 86 }).toFile(path.join(c.out, `motion-${o.id}-${body}.jpg`));
  }
  return res;
}
