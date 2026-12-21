// MODELS-AUDIT (lane/models-audit, 2026-12-18): the inventory's file numbers, read straight from each GLB (no browser, no Babylon).
//   npx tsx scripts/probes/models-audit/glb-stats.mts <out.json> <file-or-dir> [...]
// Per file: bytes, meshes, primitives, vertices, triangles (index count / 3; a non-indexed primitive counts its vertices / 3), skins
// and their joint counts, animations (clips), morph targets, materials, images (each one's pixel size and bytes, and the GPU memory it
// takes when decoded: RGBA 4 B/px with a 1/3 mip chain; a KTX2 map at 1 B/px, the block rate textureBytes.ts counts), extensions used.
// A file's triangles count every primitive once (a mesh instanced by two nodes is counted once: the inventory is the file's cost).
import fs from 'node:fs';
import path from 'node:path';

type Img = { w: number; h: number; mime: string; bytes: number; gpuMb: number };
function imgSize(b: Buffer, mime: string): { w: number; h: number } {
  try {
    if (b[0] === 0x89 && b[1] === 0x50) return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
    if (b[0] === 0xab && b[1] === 0x4b && b[2] === 0x54 && b[3] === 0x58) return { w: b.readUInt32LE(20), h: b.readUInt32LE(24) }; // KTX2
    if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
      const f = b.toString('ascii', 12, 16);
      if (f === 'VP8X') return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
      if (f === 'VP8L') { const v = b.readUInt32LE(21); return { w: 1 + (v & 0x3fff), h: 1 + ((v >> 14) & 0x3fff) }; }
      if (f === 'VP8 ') return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
    }
    if (b[0] === 0xff && b[1] === 0xd8) {
      let i = 2;
      while (i < b.length) {
        if (b[i] !== 0xff) { i++; continue; }
        const m = b[i + 1]; const len = b.readUInt16BE(i + 2);
        if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5) };
        i += 2 + len;
      }
    }
  } catch { /* unknown */ }
  return { w: 0, h: 0 };
}

export function glbStats(file: string) {
  const buf = fs.readFileSync(file);
  if (buf.readUInt32LE(0) !== 0x46546c67) return { file, error: 'not a GLB' };
  const jsonLen = buf.readUInt32LE(12);
  const j = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));
  const binStart = 20 + jsonLen + 8;
  const acc = j.accessors ?? [], bvs = j.bufferViews ?? [];
  let prims = 0, verts = 0, tris = 0, morphs = 0;
  for (const m of j.meshes ?? []) for (const p of m.primitives ?? []) {
    prims++;
    const v = acc[p.attributes?.POSITION]?.count ?? 0; verts += v;
    const mode = p.mode ?? 4;
    if (mode === 4) tris += p.indices != null ? Math.floor((acc[p.indices]?.count ?? 0) / 3) : Math.floor(v / 3);
    morphs = Math.max(morphs, (p.targets ?? []).length);
  }
  const images: Img[] = (j.images ?? []).map((im: { bufferView?: number; mimeType?: string; uri?: string }) => {
    if (im.bufferView == null) return { w: 0, h: 0, mime: im.mimeType ?? 'uri', bytes: 0, gpuMb: 0 };
    const bv = bvs[im.bufferView]; const b = buf.subarray(binStart + (bv.byteOffset ?? 0), binStart + (bv.byteOffset ?? 0) + bv.byteLength);
    const { w, h } = imgSize(b, im.mimeType ?? '');
    const ktx = (im.mimeType ?? '').includes('ktx2');
    return { w, h, mime: im.mimeType ?? '', bytes: bv.byteLength, gpuMb: +((w * h * (ktx ? 1 : 4) * 4 / 3) / 1048576).toFixed(2) };
  });
  const skins = (j.skins ?? []).map((s: { joints: number[] }) => s.joints.length);
  return {
    file, bytes: buf.length, mb: +(buf.length / 1048576).toFixed(2), meshes: (j.meshes ?? []).length, prims, verts, tris, morphs,
    skins, joints: skins.length ? Math.max(...skins) : 0, clips: (j.animations ?? []).length,
    clipNames: (j.animations ?? []).slice(0, 400).map((a: { name?: string }) => a.name ?? ''),
    materials: (j.materials ?? []).length, images: images.length, imgMb: +(images.reduce((s, i) => s + i.bytes, 0) / 1048576).toFixed(2),
    gpuTexMb: +images.reduce((s, i) => s + i.gpuMb, 0).toFixed(1), maxTex: images.reduce((s, i) => Math.max(s, i.w, i.h), 0),
    ext: j.extensionsUsed ?? [], nodes: (j.nodes ?? []).length,
  };
}

const [out, ...inputs] = process.argv.slice(2);
if (!out || !inputs.length) { console.error('usage: glb-stats.mts <out.json> <file-or-dir> ...'); process.exit(2); }
const files: string[] = [];
for (const p of inputs) {
  const st = fs.statSync(p);
  if (st.isDirectory()) for (const f of fs.readdirSync(p).sort()) { if (f.endsWith('.glb')) files.push(path.join(p, f)); }
  else files.push(p);
}
const rows = files.map((f) => glbStats(f));
fs.writeFileSync(out, JSON.stringify(rows, null, 1));
for (const r of rows) {
  if ('error' in r) { console.log(r.file, r.error); continue; }
  console.log([path.relative(process.cwd(), r.file), `${r.mb}MB`, `tris ${r.tris}`, `verts ${r.verts}`, `prims ${r.prims}`, `joints ${r.joints}`, `skins ${r.skins.length}`, `clips ${r.clips}`, `morphs ${r.morphs}`, `mats ${r.materials}`, `imgs ${r.images} (${r.imgMb}MB file, ${r.gpuTexMb}MB gpu, max ${r.maxTex})`, (r.ext as string[]).join(',')].join(' | '));
}
