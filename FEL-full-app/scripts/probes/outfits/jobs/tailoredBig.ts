// THE TAILORED OUTFIT, LARGE (docs/OUTFITS.md §9): the frames a seam, a cuff or an armpit can be judged from. The game's renderer on
// the Closet's stage, the tailored file only (closet.tailored 1). Per body: a close sheet (upper body from four sides, then the belt
// line) and two motion sheets (run + jump shot, crossover + crouch), each clip PLAYED and caught at two moments from the front
// quarter and two from the back quarter. Every PNG is under 4000 px. SHAPE='{"chest":1.6,...}' wears a Creator bulk as well.
//   JOB=tailoredBig OUT=<dir> ONLY=<outfit id> [BODIES=male,female] [SETS=close,motion,boots] [SWING=1] [BODYFILE=path] [TAG=name] [SHAPE=json] npx tsx scripts/probes/outfits/rig.mts
import path from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import type { Ctx } from '../ctx';
import { OUTFITS } from '@/lib/outfits/registry';
import { lookFor } from '../look';
const W = 900, H = 960, BAR = 28;
const label = (t: string, w: number): Buffer => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${BAR}"><rect width="100%" height="100%" fill="#0b0d12"/><text x="8" y="19" font-family="monospace" font-size="15" fill="#cfd6e4">${t.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text></svg>`);
async function grid(file: string, rows: { text: string; tiles: Buffer[] }[]): Promise<void> {
  const cols = Math.max(...rows.map((r) => r.tiles.length)); const comp: OverlayOptions[] = [];
  rows.forEach((r, i) => { comp.push({ input: label(r.text, W * cols), left: 0, top: i * (H + BAR) }); r.tiles.forEach((t, k) => comp.push({ input: t, left: k * W, top: i * (H + BAR) + BAR })); });
  await sharp({ create: { width: W * cols, height: rows.length * (H + BAR), channels: 3, background: '#0b0d12' } }).composite(comp).png().toFile(file);
  console.log('wrote', file, W * cols, 'x', rows.length * (H + BAR));
}
// (the Closet's animator owns the hoops clips: its crossover is bball_crossover_left, and its deepest knee bend is the dunk landing's crouch;
// the library's ex_squat belongs to the exercise stage)
const MOVES: [string, number, number][] = [['run', 20, 5], ['jumpshot', 14, 8], ['bball_crossover_left', 8, 8], ['dunk_land_crouch', 6, 6]];
export async function run(c: Ctx): Promise<unknown> {
  const only = (process.env.ONLY ?? 'adventurer_first').split(','), bodies = (process.env.BODIES ?? 'male,female').split(','), sets = (process.env.SETS ?? 'close,motion').split(',');
  const tag = process.env.TAG ? `-${process.env.TAG}` : '', shape = process.env.SHAPE ? JSON.parse(process.env.SHAPE) as Record<string, number> : null;
  for (const o of OUTFITS.filter((x) => only.includes(x.id))) for (const body of bodies as ('male' | 'female')[]) {
    const page = await c.open({ w: W, h: H, feel: { 'closet.tailored': Number(process.env.TAILORED ?? 1), 'closet.outfitSwing': process.env.SWING === '1' ? 1 : 0 } });
    // BODYFILE=/models/candidates/fel-kit-female.rerig-v2.glb wears the outfit on another file of the same kit body (a re-rigged female)
    if (process.env.BODYFILE) await c.of(page, 'load', process.env.BODYFILE, body === 'male' ? 'kit-male' : 'kit-female');
    else await c.of(page, 'load', body === 'male' ? 'kit-male' : 'kit-female');
    const look = lookFor(o, body, null, process.env.SWING === '1') as { creator?: { shape?: { girth?: Record<string, number> } } };
    if (shape && look.creator) look.creator = { ...look.creator, shape: { ...(look.creator.shape ?? { face: {}, body: {} }), girth: shape } } as never;
    await c.of(page, 'wear', look); await c.of(page, 'frames', 120);
    console.log(o.id, body, tag, 'drawn from', JSON.stringify(await page.evaluate(() => (window as unknown as { __OF: { spawned: { root: { metadata: { felTailored?: unknown; felClothes?: { pieces: number } | null } } } } }).__OF.spawned.root.metadata.felTailored ?? 'the stand-in')));
    const stem = path.join(c.out, `${o.id}-${body}${tag}`);
    if (sets.includes('close')) {
      const rows: { text: string; tiles: Buffer[] }[] = [];
      for (const [text, shot, zoom, tilt] of [['upper body: front, front quarter, back quarter, back', 'bust', 0.6, 0], ['belt line and skirt: front, front quarter, back quarter, back', 'full', 0.5, 0]] as [string, string, number, number][]) {
        const tiles: Buffer[] = [];
        for (const yaw of [0, 35, 150, 180]) { await c.of(page, 'view', yaw, shot, zoom, tilt); tiles.push(await c.shot(page)); }
        rows.push({ text: `${o.id} · ${body}${tag} · ${text}`, tiles });
      }
      await grid(`${stem}-5-close-large.png`, rows);
    }
    if (sets.includes('boots')) {
      // the boots, large: the stage's own full-body camera brought down to the shins and in (the stage frames a whole body or a bust)
      const tiles: Buffer[] = [];
      for (const yaw of [0, 60, 180, 240]) {
        await c.of(page, 'view', yaw, 'full', 1, 0);
        await page.evaluate(() => {
          const of = (window as unknown as { __OF: { scene: { activeCamera: { target: { y: number }; radius: number } | null; render(): void } } }).__OF, cam = of.scene.activeCamera;
          if (cam) { cam.target.y = 0.3; cam.radius *= 0.3; } of.scene.render(); of.scene.render();
        });
        tiles.push(await c.shot(page));
      }
      await grid(`${stem}-8-boots.png`, [{ text: `${o.id} · ${body}${tag} · boots: front, outside quarter, back, inside quarter`, tiles }]);
    }
    if (sets.includes('motion')) for (const [n, pair] of [[6, MOVES.slice(0, 2)], [7, MOVES.slice(2)]] as [number, typeof MOVES][]) {
      const rows: { text: string; tiles: Buffer[] }[] = [];
      for (const [clip, lead, gap] of pair) {
        const tiles: Buffer[] = [];
        for (const yaw of [30, 205]) {
          await c.of(page, 'view', yaw, 'full', 0.62);
          if (!(await c.of<boolean>(page, 'run', clip, lead))) { console.log(o.id, 'no clip', clip); continue; }
          tiles.push(await c.shot(page)); await c.of(page, 'step', gap); tiles.push(await c.shot(page));
        }
        if (tiles.length) rows.push({ text: `${o.id} · ${body}${tag} · ${clip} · two moments from the front quarter, two from the back quarter`, tiles });
      }
      if (rows.length) await grid(`${stem}-${n}-motion-${pair.map(([k]) => k.replace(/^(ex|bball|dunk)_/, '')).join('-')}.png`, rows);
      await c.of(page, 'run', 'idle_stand', 4);
    }
    await page.context().close();
  }
  return {};
}
