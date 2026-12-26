// THE STAGE, before | after (closet.stageV2), with the readability probe's pattern: the same outfits under the old light and the new,
// and per picture the mean colour of the garment, of the skin, the share of blown-out pixels (any channel ≥ 250) on the body, and
// the plinth's darkness under the feet. A white set must stay white (r ≈ g ≈ b), skin must not clip.
//   JOB=stage OUT=<dir> npx tsx scripts/probes/outfits/rig.mts
import path from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import type { Ctx } from '../ctx';
import { getOutfit } from '@/lib/outfits/registry';
import { lookFor } from '../look';
const W = 420, H = 620, IDS = ['athletic_first', 'adventurer_first', 'streetwear_first'];
async function measure(png: Buffer): Promise<Record<string, number>> {
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const box = (x0: number, y0: number, x1: number, y1: number) => { let r = 0, g = 0, b = 0, n = 0, hot = 0; for (let y = Math.round(y0 * info.height); y < y1 * info.height; y++) for (let x = Math.round(x0 * info.width); x < x1 * info.width; x++) { const i = (y * info.width + x) * 3; r += data[i]; g += data[i + 1]; b += data[i + 2]; n++; if (Math.max(data[i], data[i + 1], data[i + 2]) >= 250) hot++; } return { r: r / n, g: g / n, b: b / n, hot: hot / n }; };
  const chest = box(0.46, 0.30, 0.54, 0.36), face = box(0.47, 0.185, 0.53, 0.215), floor = box(0.40, 0.80, 0.60, 0.83), body = box(0.3, 0.12, 0.7, 0.82);
  const lum = (c: { r: number; g: number; b: number }) => +(0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b).toFixed(1);
  return { chestLum: lum(chest), chestBlueCast: +(chest.b - chest.r).toFixed(1), faceLum: lum(face), faceRedOverBlue: +(face.r / Math.max(1, face.b)).toFixed(2), floorLum: lum(floor), blownOutShare: +body.hot.toFixed(4) };
}
export async function run(c: Ctx): Promise<unknown> {
  const res: Record<string, unknown> = {}; const cols: Buffer[][] = [];
  for (const v2 of [0, 1]) {
    const page = await c.open({ w: W, h: H, feel: { 'closet.stageV2': v2 } });
    await c.of(page, 'load', 'kit-male');
    const col: Buffer[] = [];
    for (const id of IDS) {
      await c.of(page, 'wear', lookFor(getOutfit(id)!, 'male'));
      await c.of(page, 'view', -20, 'full');
      const png = await c.shot(page); col.push(png);
      const m = await measure(png); res[`${id}@v${v2 + 1}`] = m; console.log(id, v2 ? 'after' : 'before', JSON.stringify(m));
    }
    cols.push(col); await page.context().close();
  }
  const comp: OverlayOptions[] = [];
  IDS.forEach((_, i) => { comp.push({ input: cols[0][i], left: i * 2 * W, top: 0 }); comp.push({ input: cols[1][i], left: i * 2 * W + W, top: 0 }); });
  await sharp({ create: { width: W * 2 * IDS.length, height: H, channels: 3, background: '#0b0d12' } }).composite(comp).jpeg({ quality: 88 }).toFile(path.join(c.out, 'stage-before-after.jpg'));
  return res;
}
