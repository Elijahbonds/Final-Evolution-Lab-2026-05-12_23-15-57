// the control: today's default look on the male kit body, on today's stage (front / side / back), with its numbers
import fs from 'node:fs';
import type { Ctx } from '../rig.mts';
export async function run(c: Ctx): Promise<unknown> {
  const page = await c.open();
  console.log(await c.of(page, 'load', 'kit-male'));
  await c.of(page, 'wear', { wardrobe: { tops: 'top_lab', shorts: 'shorts_court', shoes: 'shoes_flight' } });
  for (const yaw of [0, 90, 180]) { await c.of(page, 'view', yaw, 'full'); fs.writeFileSync(`${c.out}/smoke-${yaw}.png`, await c.shot(page)); }
  const s = await c.of(page, 'stats'); console.log(JSON.stringify(s)); return s;
}
