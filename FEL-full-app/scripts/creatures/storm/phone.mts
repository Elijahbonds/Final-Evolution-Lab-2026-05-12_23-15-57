// The storm bodies' phone file, last step: one painted map in place of four (lib/babylon/creatures/stormLean.ts reads it).
//   PY=<python with bpy> BONES=2 npx tsx scripts/creatures/storm/phone.mts <in.glb> <out.glb>
//   rgb    the colour, darker in the hollows (the baked occlusion) and the sculpt's edges and cracks painted in from the normal map
//   alpha  how much the point glows, square-rooted (its hue is the shader's)
// KTX2 with the art pipeline's own encoder (scripts/art/ktx2Map.mts). relay.py then lays the map out in fewer pieces
// (fewer points for the same triangles) and keeps at most BONES bones to a point. Shape and clips are untouched.
import { NodeIO } from '@gltf-transform/core';
import { prune } from '@gltf-transform/functions';
import { KHRTextureBasisu } from '@gltf-transform/extensions';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { encodeMapKtx2, ktx2Size } from '../../art/ktx2Map.mts';
const HOLLOW = 0.35, EDGE = 1.5, CRACK = 2.4, EDGE_MAX = 0.4, CRACK_MAX = 0.48;   // by eye
const [src, out, look] = process.argv.slice(2);
const io = new NodeIO().registerExtensions([KHRTextureBasisu]), doc = await io.read(src), tex = doc.getRoot().listTextures(), mat = doc.getRoot().listMaterials()[0];
const raw = async (k: string, blur = 0) => { let s = sharp(tex.find((t) => t.getName().endsWith(`_${k}`))!.getImage()!).removeAlpha().toColourspace('srgb'); if (blur) s = s.blur(blur); return s.raw().toBuffer({ resolveWithObject: true }); };
const color = await raw('color'), W = color.info.width, H = color.info.height, orm = await raw('orm'), glow = await raw('glow'), fine = await raw('normal', 0.6), wide = await raw('normal', 2.5);
if ([orm, glow, fine].some((m) => m.info.width !== W)) throw new Error('maps of different sizes');
const lin = (v: number) => (v / 255) ** 2.2, bend = (m: Buffer, x: number, y: number, d: number) => {   // > 0 on an edge, < 0 in a crack
  const at = (i: number, j: number, c: number) => m[(Math.min(H - 1, Math.max(0, j)) * W + Math.min(W - 1, Math.max(0, i))) * 3 + c] / 127.5 - 1;
  return (at(x + d, y, 0) - at(x - d, y, 0) - (at(x, y + d, 1) - at(x, y - d, 1))) / 2;
};
const px = Buffer.alloc(W * H * 4);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const i = y * W + x, b = bend(fine.data, x, y, 1) * 0.6 + bend(wide.data, x, y, 3) * 0.4, g = Math.max(lin(glow.data[i * 3]), lin(glow.data[i * 3 + 1]), lin(glow.data[i * 3 + 2]));
  const k = (1 - HOLLOW * (1 - orm.data[i * 3] / 255)) * (1 + (b > 0 ? Math.min(EDGE_MAX, b * EDGE) : -Math.min(CRACK_MAX, -b * CRACK)));
  for (let c = 0; c < 3; c++) px[i * 4 + c] = Math.min(255, Math.round(255 * Math.min(1, lin(color.data[i * 3 + c]) * k) ** (1 / 2.2)));
  px[i * 4 + 3] = Math.round(255 * Math.min(1, g) ** 0.5);
}
let png: Buffer = await sharp(px, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
if (process.env.PY) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-')), prim = doc.getRoot().listMeshes()[0].listPrimitives()[0], sem = prim.listSemantics(), at = (k: string) => path.join(dir, k);
  const kind = (k: string): [string, number] => [k === 'JOINTS_0' ? '<u2' : '<f4', prim.getAttribute(k)!.getElementSize()];
  for (const k of sem) { const a = prim.getAttribute(k)!, n = a.getCount(), c = a.getElementSize(), v = k === 'JOINTS_0' ? new Uint16Array(n * c) : new Float32Array(n * c), e: number[] = []; for (let i = 0; i < n; i++) { a.getElement(i, e); v.set(e.slice(0, c), i * c); } fs.writeFileSync(at(`${k}.bin`), new Uint8Array(v.buffer)); }
  fs.writeFileSync(at('index.bin'), new Uint8Array(Uint32Array.from(prim.getIndices()!.getArray()!).buffer)); fs.writeFileSync(at('map.png'), png); fs.writeFileSync(at('in.json'), JSON.stringify({ arrays: Object.fromEntries(sem.map((k) => [k, kind(k)])), bones: Number(process.env.BONES ?? 2), angle: Number(process.env.ANGLE ?? 100) }));
  console.log(execFileSync(process.env.PY, [new URL('./relay.py', import.meta.url).pathname, dir], { encoding: 'utf8' }).trim().split('\n').pop());
  const back = (k: string) => { const b = fs.readFileSync(at(k)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer; };
  for (const k of sem) prim.getAttribute(k)!.setNormalized(false).setArray(k === 'JOINTS_0' ? new Uint16Array(back(`${k}.bin`)) : new Float32Array(back(`${k}.bin`)));
  prim.getIndices()!.setArray(new Uint16Array(new Uint32Array(back('index.bin')))); png = fs.readFileSync(at('map.png')); fs.rmSync(dir, { recursive: true });
}
if (look) fs.writeFileSync(look, png);
const map = tex.find((t) => t.getName().endsWith('_color'))!, b = await encodeMapKtx2(new Uint8Array(png), 1024, 'color', { quality: 220, level: 3 }), s = ktx2Size(b)!;
map.setImage(b).setMimeType('image/ktx2'); console.log(map.getName(), `${s.w}x${s.h}`, Math.round(b.length / 1024), 'KB');
mat.setNormalTexture(null).setOcclusionTexture(null).setMetallicRoughnessTexture(null).setEmissiveTexture(null).setEmissiveFactor([0, 0, 0]); await doc.transform(prune({ keepAttributes: true, keepLeaves: true, keepSolidTextures: true }));
doc.createExtension(KHRTextureBasisu).setRequired(true);
fs.writeFileSync(out, await io.writeBinary(doc)); console.log('wrote', out, Math.round(fs.statSync(out).size / 1024), 'KB');
