// THE OUTFIT SHEET and its numbers: every registered built or kit outfit × male / female × front / side / back on the Closet's stage,
// one contact sheet per body, and what each costs over the bare body (→ lib/outfits/measured.json with WRITE=1).
//   JOB=sheet OUT=<dir> [TIER=mobile] [ONLY=id,id] [BODIES=male,female,scan] [SWING=1] [WRITE=1] [TAG=..] npx tsx scripts/probes/outfits/rig.mts
import fs from 'node:fs';
import path from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import type { Ctx } from '../ctx';
import { OUTFITS } from '@/lib/outfits/registry';
import { fitFor } from '@/lib/outfits/wear';
import { isWornMesh, lookFor } from '../look';
const W = 360, H = 540, YAWS = [0, 90, 180];
const BODY_URL: Record<string, string> = { male: 'kit-male', female: 'kit-female', scan: 'scan' };
export async function run(c: Ctx): Promise<unknown> {
  const tier = (process.env.TIER ?? 'desktop') as 'desktop' | 'mobile';
  const only = (process.env.ONLY ?? '').split(',').filter(Boolean);
  const bodies = (process.env.BODIES ?? 'male,female').split(',');
  const swing = process.env.SWING === '1';
  const tag = process.env.TAG ?? tier;
  const res: Record<string, Record<string, unknown>> = {};
  for (const body of bodies) {
    const page = await c.open({ w: W, h: H, tier });
    await c.of(page, 'load', BODY_URL[body]);
    const rows: { id: string; tiles: Buffer[] }[] = [];
    for (const o of OUTFITS) {
      if (only.length && !only.includes(o.id)) continue;
      const fit = fitFor(o, body as 'male');
      if (fit.kind === 'finished') continue;   // a whole character: scripts/probes/hero-one photographs it in the real 1v1
      if (body === 'female' && !o.fits.female) continue;
      await c.of(page, 'wear', lookFor(o, body as 'male', null, swing));
      const tiles: Buffer[] = [];
      for (const yaw of YAWS) { await c.of(page, 'view', yaw, 'full'); tiles.push(await c.shot(page)); }
      const s = await c.of<{ draws: number; tris: number; textureMB: number; meshes: Record<string, number>; errors: string[] }>(page, 'stats');
      const worn = Object.entries(s.meshes).filter(([n]) => isWornMesh(n));
      const m = { tris: worn.reduce((a, [, t]) => a + t, 0), draws: worn.length, textureMB: 0, totalDraws: s.draws, totalTris: s.tris, totalTextureMB: s.textureMB, worn: Object.fromEntries(worn), errors: s.errors };
      (res[o.id] ??= {})[body] = m;
      console.log(body, o.id, JSON.stringify(m));
      rows.push({ id: o.id, tiles });
    }
    if (rows.length) {
      const label = (t: string): Buffer => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W * 3}" height="26"><rect width="100%" height="100%" fill="#0b0d12"/><text x="8" y="18" font-family="monospace" font-size="14" fill="#cfd6e4">${t}</text></svg>`);
      const comp: OverlayOptions[] = [];
      rows.forEach((r, i) => { comp.push({ input: label(`${r.id} · ${body} · ${tag}${swing ? ' · swing' : ''}`), left: 0, top: i * (H + 26) }); r.tiles.forEach((t, k) => comp.push({ input: t, left: k * W, top: i * (H + 26) + 26 })); });
      await sharp({ create: { width: W * 3, height: rows.length * (H + 26), channels: 3, background: '#0b0d12' } }).composite(comp).jpeg({ quality: 88 }).toFile(path.join(c.out, `outfit-sheet-${body}-${tag}.jpg`));
    }
    await page.context().close();
  }
  if (process.env.WRITE === '1') {
    const f = path.resolve('lib/outfits/measured.json');
    const cur = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : { measuredAt: '', by: 'scripts/probes/outfits/jobs/sheet.ts (WRITE=1)', outfits: {} };
    cur.measuredAt = new Date().toISOString().slice(0, 10);
    for (const [id, per] of Object.entries(res)) for (const [body, m] of Object.entries(per)) { const { tris, draws, textureMB } = m as { tris: number; draws: number; textureMB: number }; ((cur.outfits[id] ??= {})[body] ??= {})[tier] = { tris, draws, textureMB }; }
    fs.writeFileSync(f, `${JSON.stringify(cur, null, 1)}\n`);
  }
  return res;
}
