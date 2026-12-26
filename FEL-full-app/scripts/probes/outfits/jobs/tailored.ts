// THE TAILORED SHEETS (docs/OUTFITS.md §6): an outfit that has a tailored file, in the game's renderer on the Closet's stage, beside
// the code-built stand-in it replaces (closet.tailored 0 | 1). Per body: front / side / back standing, then a run and a jump shot
// from the front quarter and the back quarter, then the colourways. One PNG per body and view set, each under 4000 px.
//   JOB=tailored OUT=<dir> ONLY=<outfit id> [BODIES=male,female] [TIER=mobile] [SETS=stand,motion,colours] [FEEL='{"closet.stageV2":1}'] npx tsx scripts/probes/outfits/rig.mts
import path from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import type { Ctx } from '../ctx';
import { OUTFITS } from '@/lib/outfits/registry';
import { isWornMesh, lookFor } from '../look';
const W = 500, H = 760, BAR = 28;
const COLOURWAYS: Record<string, { name: string; colours: Record<string, string>; trim?: string }[]> = {
  adventurer_first: [
    { name: 'road brown (its own)', colours: {} },
    { name: 'harbour blue', colours: { primary: '#22385C', secondary: '#D8CFC0', trim: '#B8BEC7', metal: '#C9CED6' } },
    { name: 'moss and rust', colours: { primary: '#4A5A36', secondary: '#3A2A22', trim: '#B5532A', metal: '#B98A4A' } },
    { name: 'ash and crimson, shoulders trim', colours: { primary: '#C9C5BC', secondary: '#2A2A30', trim: '#A3182C', metal: '#C9A25A' }, trim: 'yoke' },
  ],
};
const label = (t: string, w: number): Buffer => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${BAR}"><rect width="100%" height="100%" fill="#0b0d12"/><text x="8" y="19" font-family="monospace" font-size="15" fill="#cfd6e4">${t}</text></svg>`);
async function grid(file: string, rows: { text: string; tiles: Buffer[] }[]): Promise<void> {
  const cols = Math.max(...rows.map((r) => r.tiles.length)); const comp: OverlayOptions[] = [];
  rows.forEach((r, i) => { comp.push({ input: label(r.text, W * cols), left: 0, top: i * (H + BAR) }); r.tiles.forEach((t, k) => comp.push({ input: t, left: k * W, top: i * (H + BAR) + BAR })); });
  await sharp({ create: { width: W * cols, height: rows.length * (H + BAR), channels: 3, background: '#0b0d12' } }).composite(comp).png().toFile(file);
  console.log('wrote', file, W * cols, 'x', rows.length * (H + BAR));
}
export async function run(c: Ctx): Promise<unknown> {
  const only = (process.env.ONLY ?? '').split(',').filter(Boolean), bodies = (process.env.BODIES ?? 'male,female').split(','), sets = (process.env.SETS ?? 'stand,motion,colours').split(',');
  const tier = (process.env.TIER ?? 'desktop') as 'desktop' | 'mobile'; const res: Record<string, unknown> = {};
  for (const o of OUTFITS) {
    if (only.length ? !only.includes(o.id) : !(o.fits.male.kind === 'built' && o.fits.male.art)) continue;
    for (const body of bodies as ('male' | 'female')[]) {
      const fit = o.fits[body]; if (!fit || fit.kind !== 'built' || !fit.art) { console.log(o.id, body, 'has no tailored file'); continue; }
      const pages = { before: await c.open({ w: W, h: H, tier, feel: { 'closet.tailored': 0 } }), after: await c.open({ w: W, h: H, tier, feel: { 'closet.tailored': 1 } }) };
      const cost: Record<string, unknown> = {};
      for (const [k, page] of Object.entries(pages)) {
        await c.of(page, 'load', body === 'male' ? 'kit-male' : 'kit-female');
        const bare = await c.of<{ textureMB: number; draws: number }>(page, 'stats');
        await c.of(page, 'wear', lookFor(o, body, null, false)); await c.of(page, 'frames', 90);
        const s = await c.of<{ draws: number; tris: number; textureMB: number; meshes: Record<string, number>; errors: string[] }>(page, 'stats');
        const worn = Object.entries(s.meshes).filter(([n]) => isWornMesh(n));
        cost[k] = { tris: worn.reduce((a, [, t]) => a + t, 0), draws: worn.length, textureMB: +(s.textureMB - bare.textureMB).toFixed(2), worn: Object.fromEntries(worn), errors: s.errors };
      }
      console.log(o.id, body, tier, JSON.stringify(cost)); res[`${o.id}/${body}/${tier}`] = cost;
      const shots = async (page: typeof pages.before, views: [number, number][]): Promise<Buffer[]> => { const out: Buffer[] = []; for (const [yaw, zoom] of views) { await c.of(page, 'view', yaw, 'full', zoom); out.push(await c.shot(page)); } return out; };
      const stem = path.join(c.out, `${o.id}-${body}${tier === 'mobile' ? '-phone' : ''}`);
      if (sets.includes('stand')) {
        const v: [number, number][] = [[0, 1], [90, 1], [180, 1]];
        await grid(`${stem}-1-standing.png`, [{ text: `${o.id} · ${body} · BEFORE (code-built stand-in)  |  AFTER (tailored file) · front, side, back`, tiles: [...await shots(pages.before, v), ...await shots(pages.after, v)] }]);
        const z: [number, number][] = [[0, 1.9], [35, 1.9], [150, 1.9], [180, 1.9]];
        const up = async (page: typeof pages.before): Promise<Buffer[]> => { const out: Buffer[] = []; for (const [yaw, zoom] of z) { await c.of(page, 'view', yaw, 'bust', zoom / 1.9); out.push(await c.shot(page)); } return out; };
        await grid(`${stem}-2-close.png`, [{ text: `${o.id} · ${body} · AFTER, upper body`, tiles: await up(pages.after) }]);
      }
      if (sets.includes('motion')) {
        const rows: { text: string; tiles: Buffer[] }[] = [];
        // the clips are PLAYED (the motion job's way: a held frame of a blended clip is not the pose the game shows), then stepped
        for (const clip of ['run', 'jumpshot']) {
          for (const [k, page] of Object.entries(pages)) {
            const tiles: Buffer[] = [];
            for (const yaw of [30, 200]) {
              await c.of(page, 'view', yaw, 'full', 1.25);
              if (!(await c.of<boolean>(page, 'run', clip, 20))) { console.log(o.id, 'no clip', clip); continue; }
              for (let i = 0; i < 3; i++) { await c.of(page, 'step', clip === 'run' ? 4 : 7); tiles.push(await c.shot(page)); }
            }
            rows.push({ text: `${o.id} · ${body} · ${clip} · ${k === 'before' ? 'BEFORE (stand-in)' : 'AFTER (tailored)'} · three moments from the front quarter, three from the back quarter`, tiles });
          }
        }
        await grid(`${stem}-3-motion.png`, rows);
      }
      if (sets.includes('colours')) {
        const tiles: Buffer[] = []; const names: string[] = [];
        for (const cw of COLOURWAYS[o.id] ?? [{ name: 'its own', colours: {} }]) {
          await c.of(pages.after, 'run', 'idle_stand', 2); await c.of(pages.after, 'wear', lookFor(o, body, { colours: cw.colours, trim: cw.trim } as never, false)); await c.of(pages.after, 'frames', 30);
          for (const yaw of names.length ? [20] : [20, 160]) { await c.of(pages.after, 'view', yaw, 'full', 1); tiles.push(await c.shot(pages.after)); }
          names.push(cw.name);
        }
        await grid(`${stem}-4-colourways.png`, [{ text: `${o.id} · ${body} · colourways: ${names.join(' | ')}`, tiles: tiles.slice(0, 8) }]);
      }
      for (const p of Object.values(pages)) await p.context().close();
    }
  }
  return res;
}
