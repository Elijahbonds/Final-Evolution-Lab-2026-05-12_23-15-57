// asset-audit — what a shipped .glb actually carries, for the art pass's console-grade audit (lane/art-plan, 2026-12-04).
//
// It extends scripts/probes/owner-calls/glb-info.mjs (the same @gltf-transform reader) with what the art bar needs: per file the
// triangles and vertices, skins (joint counts and whether the 22 FEL bones are present), morph targets (blendshapes), the mesh
// parts by name (so eyes, teeth, hair and garments show), every material with its map set and the size of each map, the material
// extensions (sheen, clearcoat, transmission, …) and whether any LOD extension or file is present. Read-only; nothing is written.
//
//   node scripts/probes/art-plan/asset-audit.mjs public/models/candidates/fel-kit-male.glb [...more.glb]   # one JSON line each
//   node scripts/probes/art-plan/asset-audit.mjs --table <files...>                                          # a Markdown row each
//   node scripts/probes/art-plan/asset-audit.mjs --selftest                                                   # the control
//
// The control (--selftest) builds a document in memory with a known answer (2 triangles, 1 joint, 2 morph targets, a 4x4 normal map
// and a sheen material), writes it to a buffer, reads it back through the same path and checks every count. Run it first.
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRMaterialsSheen } from '@gltf-transform/extensions';
import { statSync } from 'node:fs';

const FEL22 = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand',
  'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg',
  'RightLeg', 'RightFoot', 'RightToeBase'];

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
// Draco-compressed files (the Meshy hoop, the story hub, the Venice palms' LOD0) need the decoder; draco3dgltf is already a
// dependency (package.json), so this adds none.
try { const draco = (await import('draco3dgltf')).default; io.registerDependencies({ 'draco3d.decoder': await draco.createDecoderModule() }); } catch { /* no decoder: Draco files report an error line */ }

function sizeOf(tex) { if (!tex) return null; const s = tex.getSize(); return s ? `${s[0]}` + (s[0] === s[1] ? '' : `x${s[1]}`) : '?'; }

export function auditDoc(doc) {
  const r = doc.getRoot();
  let tris = 0, verts = 0;
  const parts = [];
  const morphNames = new Set();
  let morphCount = 0;
  for (const m of r.listMeshes()) {
    let mt = 0;
    for (const p of m.listPrimitives()) {
      const i = p.getIndices(); const pos = p.getAttribute('POSITION');
      const t = (i ? i.getCount() : pos.getCount()) / 3; tris += t; mt += t; verts += pos.getCount();
      morphCount = Math.max(morphCount, p.listTargets().length);
      p.listTargets().forEach((t) => { if (t.getName()) morphNames.add(t.getName()); });
    }
    const tn = m.getExtras()?.targetNames; if (Array.isArray(tn)) tn.forEach((n) => { if (n) morphNames.add(n); });
    parts.push({ name: m.getName(), tris: Math.round(mt), morphs: m.listPrimitives()[0]?.listTargets().length ?? 0 });
  }
  const skins = r.listSkins().map((s) => { const names = s.listJoints().map((j) => j.getName().replace(/^mixamorig:/, '')); return { joints: names.length, fel22: FEL22.every((b) => names.includes(b)), extra: names.filter((n) => !FEL22.includes(n)).slice(0, 12) }; });
  const mats = r.listMaterials().map((mat) => {
    const maps = {};
    const slot = (k, t) => { const s = sizeOf(t); if (s) maps[k] = s; };
    slot('base', mat.getBaseColorTexture()); slot('normal', mat.getNormalTexture()); slot('mr', mat.getMetallicRoughnessTexture());
    slot('ao', mat.getOcclusionTexture()); slot('emis', mat.getEmissiveTexture());
    const ext = mat.listExtensions().map((e) => e.extensionName.replace('KHR_materials_', ''));
    // extension textures (sheen, clearcoat, transmission, specular, thickness, anisotropy …): read every getter that returns a Texture
    for (const e of mat.listExtensions()) {
      const proto = Object.getPrototypeOf(e);
      for (const fn of Object.getOwnPropertyNames(proto)) {
        if (/^get\w*Texture$/.test(fn)) { try { const t = e[fn](); const s = sizeOf(t); if (s) maps[`${e.extensionName.replace('KHR_materials_', '')}.${fn.slice(3, -7)}`] = s; } catch { /* ignore */ } }
      }
    }
    return { name: mat.getName(), alpha: mat.getAlphaMode(), rough: +mat.getRoughnessFactor().toFixed(2), metal: +mat.getMetallicFactor().toFixed(2), ext, maps };
  });
  const texSizes = r.listTextures().map((t) => sizeOf(t));
  const texPx = r.listTextures().reduce((a, t) => { const s = t.getSize(); return a + (s ? s[0] * s[1] : 0); }, 0);
  const used = r.listExtensionsUsed().map((e) => e.extensionName);
  return { tris: Math.round(tris), verts, parts, skins, morphTargets: morphCount, morphNames: [...morphNames].slice(0, 60), nMorphNames: morphNames.size, mats, texSizes, texMpx: +(texPx / 1e6).toFixed(2), anims: r.listAnimations().length, extUsed: used, lodExt: used.includes('MSFT_lod') };
}

async function selftest() {
  const doc = new Document(); const buf = doc.createBuffer();
  const pos = doc.createAccessor().setType('VEC3').setArray(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0])).setBuffer(buf);
  const idx = doc.createAccessor().setType('SCALAR').setArray(new Uint16Array([0, 1, 2, 1, 3, 2])).setBuffer(buf);
  const t1 = doc.createPrimitiveTarget('blink_L').setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(12)).setBuffer(buf));
  const t2 = doc.createPrimitiveTarget('jawOpen').setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(12)).setBuffer(buf));
  // a 4x4 PNG
  const sharp = (await import('sharp')).default;
  const png = await sharp({ create: { width: 4, height: 4, channels: 3, background: { r: 128, g: 128, b: 255 } } }).png().toBuffer();
  const tex = doc.createTexture('n').setImage(new Uint8Array(png)).setMimeType('image/png');
  const sheenExt = doc.createExtension(KHRMaterialsSheen);
  const mat = doc.createMaterial('skin').setNormalTexture(tex).setExtension('KHR_materials_sheen', sheenExt.createSheen().setSheenColorFactor([1, 1, 1]));
  const prim = doc.createPrimitive().setAttribute('POSITION', pos).setIndices(idx).setMaterial(mat).addTarget(t1).addTarget(t2);
  const mesh = doc.createMesh('Body').addPrimitive(prim);
  const hips = doc.createNode('Hips');
  const skin = doc.createSkin().addJoint(hips);
  const node = doc.createNode('body').setMesh(mesh).setSkin(skin);
  doc.createScene().addChild(hips).addChild(node);
  const bin = await io.writeBinary(doc);
  const a = auditDoc(await io.readBinary(bin));
  const checks = [
    ['tris 2', a.tris === 2], ['verts 4', a.verts === 4], ['1 joint', a.skins[0]?.joints === 1], ['not fel22', a.skins[0]?.fel22 === false],
    ['2 morphs', a.morphTargets === 2], ['morph names', a.morphNames.join() === 'blink_L,jawOpen'], ['normal 4', a.mats[0].maps.normal === '4'],
    ['sheen ext', a.mats[0].ext.includes('sheen')], ['no lod', a.lodExt === false],
  ];
  const bad = checks.filter(([, ok]) => !ok);
  console.log(JSON.stringify(a)); console.log(bad.length ? `SELFTEST FAIL: ${bad.map(([n]) => n).join(', ')}` : `SELFTEST PASS (${checks.length} checks)`);
  process.exit(bad.length ? 1 : 0);
}

const args = process.argv.slice(2);
if (args[0] === '--selftest') await selftest();
const table = args[0] === '--table'; const files = table ? args.slice(1) : args;
if (table) console.log('| file | KB | tris | verts | joints | FEL22 | morphs | materials (maps) | textures | anims |\n|---|---|---|---|---|---|---|---|---|---|');
for (const f of files) {
  try {
    const a = auditDoc(await io.read(f)); const kb = Math.round(statSync(f).size / 1024);
    if (!table) { console.log(JSON.stringify({ f, kb, ...a })); continue; }
    const mats = a.mats.map((m) => `${m.name}${m.ext.length ? '[' + m.ext.join('+') + ']' : ''}{${Object.entries(m.maps).map(([k, v]) => k + ' ' + v).join(', ')}}`).join('; ');
    console.log(`| ${f} | ${kb} | ${a.tris} | ${a.verts} | ${a.skins.map((s) => s.joints).join('/') || '-'} | ${a.skins.length ? (a.skins.every((s) => s.fel22) ? 'yes' : 'no') : '-'} | ${a.morphTargets} | ${mats} | ${a.texSizes.join(',')} | ${a.anims} |`);
  } catch (e) { console.log(f, String(e).slice(0, 160)); }
}
