// THE CLIPPING PROBE: the body coming through a garment, counted in pixels against a control. Every skin mesh is drawn flat red and
// everything worn flat black, in idle / run / jump / dunk / crouch from the front, the side and the back. Skin a player is meant to
// see (a face, an arm, a knee between shorts and boots) is a large red area that reaches the outline of the body. Skin that comes
// THROUGH cloth is a red island with cloth all round it. The number is the island pixels as a share of the body's pixels, summed
// over the fifteen pictures; the control is the starter kit, which has shipped. WRITE=1 stores it in lib/outfits/measured.json
// (`clip`), where scripts/outfit-tests.ts holds every outfit to the control plus its allowance.
//   JOB=clip OUT=<dir> [ONLY=id,id] [BODIES=male,female] [SWING=1] [WRITE=1] [BAD=1] npx tsx scripts/probes/outfits/rig.mts
import fs from 'node:fs';
import path from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import type { Ctx } from '../ctx';
import { OUTFITS } from '@/lib/outfits/registry';
import { fitFor } from '@/lib/outfits/wear';
import { lookFor } from '../look';
const W = 360, H = 540;
const POSES: [string, string, number][] = [['idle', 'idle_stand', 0.2], ['run', 'run', 0.3], ['jump', 'jumpshot', 0.45], ['dunk', 'dunk_finish_tomahawk', 0.45], ['crouch', 'dunk_land_crouch', 0.5]];
const YAWS = [0, 90, 180];
/** A red island larger than this many pixels (of a 360x540 picture) is skin the design leaves bare between two garments (a forearm
 *  between an elbow sleeve and a hand wrap is ~870, an ankle between a trouser and a shoe ~100 to 400: both seen and checked on the
 *  marked sheets), not a poke-through, which is a speck. The first run used 900 and counted those gaps. NEW, a heuristic. */
const ISLAND_MAX = 60;
async function islands(png: Buffer): Promise<{ island: number; body: number; marked: Buffer }> {
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = info.width, h = info.height, n = w * h;
  const cls = new Uint8Array(n);   // 0 background, 1 worn / other, 2 skin
  for (let i = 0; i < n; i++) { const r = data[i * 3], g = data[i * 3 + 1], b = data[i * 3 + 2]; cls[i] = r > 110 && g < 90 && b < 90 ? 2 : b > r + 40 && b > 90 ? 0 : 1; }
  // (Background is what is BLUE, not "whatever is neither pure red nor pure black": the first cut of this probe called every
  //  antialiased edge pixel background, so a small island always touched "background" and was never counted. The known-bad
  //  control, BAD=1, a buckle painted as skin in the middle of a coat, read 0 and showed it.)
  const seen = new Uint8Array(n); let island = 0, body = 0; const out = Buffer.from(data);
  for (let i = 0; i < n; i++) if (cls[i]) body++;
  for (let s = 0; s < n; s++) {
    if (cls[s] !== 2 || seen[s]) continue;
    const stack = [s], comp: number[] = []; seen[s] = 1; let open = false;
    while (stack.length) {
      const i = stack.pop()!; comp.push(i); const x = i % w, y = (i / w) | 0;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) {
        if (j < 0) { open = true; continue; }
        if (cls[j] === 0) open = true; else if (cls[j] === 2 && !seen[j]) { seen[j] = 1; stack.push(j); }
      }
    }
    if (!open && comp.length <= ISLAND_MAX) { island += comp.length; for (const i of comp) { out[i * 3] = 255; out[i * 3 + 1] = 255; out[i * 3 + 2] = 0; } }
  }
  return { island, body, marked: await sharp(out, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer() };
}
export async function run(c: Ctx): Promise<unknown> {
  const only = (process.env.ONLY ?? '').split(',').filter(Boolean), bodies = (process.env.BODIES ?? 'male,female').split(','), swing = process.env.SWING === '1';
  // BAD=1: the known-bad control. The outfit's own parts (a belt) are painted as skin, so the probe MUST report islands; never written.
  const bad = process.env.BAD === '1' ? '^cpart' : '';
  const res: Record<string, Record<string, number>> = {}; const detail: Record<string, unknown> = {};
  for (const body of bodies) {
    const page = await c.open({ w: W, h: H });
    await c.of(page, 'load', body === 'male' ? 'kit-male' : 'kit-female');
    for (const o of OUTFITS) {
      if ((only.length && !only.includes(o.id)) || fitFor(o, body as 'male').kind === 'finished' || (body === 'female' && !o.fits.female)) continue;
      await c.of(page, 'wear', lookFor(o, body as 'male', null, swing));
      let island = 0, total = 0; const tiles: Buffer[] = []; const per: Record<string, number> = {};
      for (const [name, clip, at] of POSES) {
        if (!(await c.of<boolean>(page, 'pose', clip, at))) { console.log(o.id, 'no clip', clip); continue; }
        for (const yaw of YAWS) {
          await c.of(page, 'view', yaw, 'full');
          await c.of(page, 'mask', 'skin', false, bad); await c.of(page, 'frames', 2);
          const m = await islands(await c.shot(page));
          await c.of(page, 'mask', 'off');
          island += m.island; total += m.body; per[`${name}@${yaw}`] = m.island; tiles.push(m.marked);
        }
      }
      const share = +(island / Math.max(1, total)).toFixed(5);
      (res[body] ??= {})[o.id] = share; detail[`${o.id}-${body}`] = per;
      console.log(body, o.id, 'through-cloth share', share, JSON.stringify(per));
      const cols = YAWS.length, tw = W / 2, th = H / 2;
      const small = await Promise.all(tiles.map((t) => sharp(t).resize(tw, th).toBuffer()));
      await sharp({ create: { width: tw * cols * POSES.length, height: th, channels: 3, background: '#000' } })
        .composite(small.map((t, i) => ({ input: t, left: i * tw, top: 0 }))).jpeg({ quality: 85 }).toFile(path.join(c.out, `clip-${o.id}-${body}${swing ? '-swing' : ''}.jpg`));
    }
    await page.context().close();
  }
  if (process.env.WRITE === '1' && !bad) {
    const f = path.resolve('lib/outfits/measured.json');
    const cur = JSON.parse(fs.readFileSync(f, 'utf8'));
    cur.clip ??= {}; for (const [body, per] of Object.entries(res)) cur.clip[body] = { ...(cur.clip[body] ?? {}), ...per };
    fs.writeFileSync(f, `${JSON.stringify(cur, null, 1)}\n`);
  }
  return { share: res, detail };
}
