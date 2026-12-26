#!/usr/bin/env -S npx tsx
/**
 * scripts/outfit-validate.ts — the outfit INTAKE command (docs/OUTFITS.md §5). Point it at a tailored outfit file from the art agent
 * or from scripts/avatar/hero-one; it says whether the file can be finished here, and why not.
 *   npx tsx scripts/outfit-validate.ts <path/to/<outfitId>-<male|female>.glb> [more files]
 * Exit 0 = every file passes. It changes nothing.
 */
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { checkOutfitFile } from './art/outfitCheck';

async function main(): Promise<void> {
  const files = process.argv.slice(2);
  if (!files.length) { console.error('usage: npx tsx scripts/outfit-validate.ts <outfitId>-<male|female>.glb …'); process.exit(2); }
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  let bad = 0;
  for (const f of files) {
    const m = /^([a-z][a-z0-9_]{2,31})-(male|female)\.glb$/.exec(path.basename(f));
    if (!m) { console.log(`FAIL ${f}: the file must be named <outfitId>-<male|female>.glb (lower case, digits, _)`); bad++; continue; }
    const r = checkOutfitFile(await io.read(f), m[1]);
    console.log(`${r.errors.length ? 'FAIL' : 'PASS'} ${f}: ${r.tris} triangles`, r.garments, r.maps);
    for (const e of r.errors) console.log('  error:', e);
    for (const w of r.warnings) console.log('  note:', w);
    if (r.errors.length) bad++;
  }
  process.exit(bad ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
