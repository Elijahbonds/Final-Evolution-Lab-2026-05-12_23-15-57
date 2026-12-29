// lane/homes-cities: play.mjs pictures side by side in one JPG. node strip.mjs <out.jpg> <a.jpg> <b.jpg> ... (HEIGHT=700, QUALITY=80)
import { createRequire } from 'node:module'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const sharp = createRequire(path.join(path.dirname(fileURLToPath(import.meta.url)), '../../../package.json'))('sharp'), [out, ...files] = process.argv.slice(2), H = Number(process.env.HEIGHT ?? 700);
const im = await Promise.all(files.map(async (f) => { const b = await sharp(f).resize({ height: H }).toBuffer(); return { b, w: (await sharp(b).metadata()).width }; })); let x = 0;
const at = im.map((i) => { const r = { input: i.b, left: x, top: 0 }; x += i.w + 6; return r; });
await sharp({ create: { width: x - 6, height: H, channels: 3, background: '#0b0d10' } }).composite(at).jpeg({ quality: Number(process.env.QUALITY ?? 80), mozjpeg: true }).toFile(out);
