// Lays shots.mts's pictures out old beside new, one sheet per form:  IN=<shots dir> OUT=<dir> npx tsx scripts/probes/rich-nature/sheet.mts
//   PAGE=nature|street  VIEWS=promenade,park,…  FORMS=computer,phone  CELL_W=640 (the width of one picture on the sheet)
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
const E = process.env, IN = E.IN!, OUT = E.OUT!, PAGE = E.PAGE ?? 'nature', VIEWS = (E.VIEWS ?? (PAGE === 'street' ? 'walk,seat,stop,square,far' : 'promenade,park,beach,ground,square,wide')).split(','), FORMS = (E.FORMS ?? 'computer,phone').split(','), W = Number(E.CELL_W ?? 640); fs.mkdirSync(OUT, { recursive: true });
const NAMES: Record<string, string> = { promenade: 'The promenade', park: 'The park', beach: 'The beach', ground: 'The ground, close', square: 'The little square', wide: 'From above', walk: 'Down the promenade', seat: 'A bench, a bin and a lamp, close', stop: 'The bus shelter', far: 'From far off (far shapes)' };
const SET = PAGE === 'street' ? { name: 'Street set, art.streetOne', old: "today's plain boxes (0)", neu: 'the street set (1)', phone: 'Phone build (844 × 390, half-size pictures, nearer far shapes)' } : { name: 'Nature set, art.natureOne', old: "today's kit models, flat ground (0)", neu: 'the nature set (1)', phone: 'Phone build (844 × 390, half-size pictures, nearer far shapes, less grass)' };
const label = (text: string, w: number, h: number, size: number): Buffer => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#14161a"/><text x="12" y="${h * 0.68}" font-family="sans-serif" font-size="${size}" fill="#f2efe8">${text}</text></svg>`);
for (const form of FORMS) {
  const meta = await sharp(path.join(IN, `${form}-${VIEWS[0]}-new.jpg`)).metadata(), H = Math.round(W * meta.height! / meta.width!), HEAD = 44, ROW = 26, GAP = 6, parts: sharp.OverlayOptions[] = [];
  const title = form === 'phone' ? SET.phone : 'Computer build (1280 × 720)';
  parts.push({ input: label(`${SET.name}: ${title}`, W * 2 + GAP, HEAD, 19), left: 0, top: 0 });
  let y = HEAD;
  for (const v of VIEWS) {
    parts.push({ input: label(`${NAMES[v] ?? v}: ${SET.old}`, W, ROW, 14), left: 0, top: y }, { input: label(`${NAMES[v] ?? v}: ${SET.neu}`, W, ROW, 14), left: W + GAP, top: y }); y += ROW;
    for (const [i, side] of ['old', 'new'].entries()) parts.push({ input: await sharp(path.join(IN, `${form}-${v}-${side}.jpg`)).resize(W, H).toBuffer(), left: i * (W + GAP), top: y });
    y += H + GAP;
  }
  const out = path.join(OUT, `${form}-old-beside-new.jpg`);
  await sharp({ create: { width: W * 2 + GAP, height: y, channels: 3, background: '#14161a' } }).composite(parts).jpeg({ quality: 86, mozjpeg: true }).toFile(out);
  console.log(out, fs.statSync(out).size);
}
