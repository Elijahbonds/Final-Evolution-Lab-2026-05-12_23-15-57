// BAKE LIGHT (lane/env-bake, 2026-12-08): the worlds' baked light and area reflections, computed once, offline (owner pick 7 Dec:
// "Baked light + shadow … plus reflections that match each place … cheap on phones because it's computed once").
// The why and the maths: lib/babylon/scene/artBakePlan.ts. No new dependency: the rig's Chromium (playwright-core), sharp, and the
// repo's declared ktx2-encoder (KTX2_ENCODER=<its dist/node/index.js> when the shared node_modules lacks it, as the world lanes did).
//
//   JOB=capture   (the rig: under /home/user/wt/gate-run.sh) for each WORLD and TIER, load the real world on the static page, let its
//                 scenery land, and call window.__FEL_ART_BAKE__.capture(): two height fields straight down (every still thing; the
//                 ground layer), the meshes they came from, the scenery knobs, and each area's reflection (.env, prefiltered on the rig).
//                 Writes <OUT>/<world>-<tier>.capture.json.
//   JOB=trace     (CPU only: under /home/user/wt/cpu-run.sh) from the captures: the control (the field against the meshes' own boxes),
//                 the sky-visibility trace (R ground, G tops, B walls at 2 m, A the floor's height), a soft blur, and the files:
//                 public/art/bake/<world>/ao_<tier>.ktx2 (UASTC + zstd, mipmapped), env_<area>_<tier>.env, manifest.json; previews in OUT.
//   env: WORLDS=venice,stonerise,sanctuary  TIERS=desktop,mobile  OUT=<scratch dir>  SITE=<built site>  PORT=3927 (docs/LANES.md)
//
//   PORT=3927 OUT=<dir> /home/user/wt/gate-run.sh 900 npx tsx scripts/art/bake-light.mts            (JOB=capture is the default)
//   JOB=trace OUT=<dir> KTX2_ENCODER=<…/dist/node/index.js> /home/user/wt/cpu-run.sh npx tsx scripts/art/bake-light.mts
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import sharp from 'sharp';
import { APP, PROFILES, WORLDS, buildSite, openWorld, serve, type World } from '../probes/env-bake/worlds.mts';
import * as planNs from '../../lib/babylon/scene/artBakePlan.ts';

const plan = ((planNs as unknown as { default?: typeof planNs }).default ?? planNs);
const { BAKE_WORLDS, MANIFEST, TRACE, aoFile, blur, envFile, heightRange, openLevel, packRgba, relativeTo, traceChannels } = plan;
type BakeManifest = planNs.BakeManifest;

const JOB = process.env.JOB ?? 'capture';
const OUT = process.env.OUT ?? '/tmp/env-bake';
const SITE = process.env.SITE ?? path.join(OUT, 'site');
const PORT = Number(process.env.PORT ?? 3927);
const worlds = (process.env.WORLDS ?? WORLDS.join(',')).split(',').filter(Boolean) as World[];
const tiers = (process.env.TIERS ?? 'desktop,mobile').split(',').filter(Boolean) as Array<'desktop' | 'mobile'>;
fs.mkdirSync(OUT, { recursive: true });
const capPath = (w: string, t: string) => path.join(OUT, `${w}-${t}.capture.json`);

async function capture() {
  await buildSite(SITE, process.env.FRESH === '1');
  if (process.env.BUNDLE_ONLY === '1') { console.log('bundled', SITE); return; }
  const { chromium } = createRequire(path.join(APP, 'package.json'))('playwright-core') as typeof import('playwright-core');
  const { chromiumExe } = await import('../probes/_chromium.mts');
  const srv = await serve(SITE, PORT);
  const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
  try {
    for (const w of worlds) for (const t of tiers) {
      const t0 = Date.now();
      const prof = t === 'mobile' ? PROFILES.phone : PROFILES.desktop;
      // the bake's own parts off while capturing (the picture of the place is taken without them: a re-bake does not feed on itself)
      const o = await openWorld(browser, srv.origin, w, prof, { 'art.bakeAo': 0, 'art.bakeReflect': 0 });
      console.log(`[${w} ${t}] open ${o.ok ? 'ok' : 'FAILED'} ${o.readySec.toFixed(0)}s ${o.errors.slice(0, 3).join(' | ')}`);
      if (!o.ok) { await o.ctx.close(); continue; }
      if (process.env.SCAN === '1') {
        const rows = await o.page.evaluate('window.__FEL_ART_BAKE__.scan()');
        fs.writeFileSync(path.join(OUT, `${w}-${t}.scan.json`), JSON.stringify(rows, null, 1));
        console.log(`[${w} ${t}] scan ${(rows as unknown[]).length} meshes`);
      }
      const res = await o.page.evaluate('window.__FEL_ART_BAKE__.capture()').catch((e: Error) => ({ error: String(e.message).slice(0, 400) }));
      if ((res as { error?: string }).error) { console.log(`[${w} ${t}] capture FAILED ${(res as { error: string }).error}`); await o.ctx.close(); continue; }
      fs.writeFileSync(capPath(w, t), JSON.stringify({ ...(res as object), commit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: APP }).toString().trim(), lines: o.lines }));
      const r = res as { meshes: string[]; groundMeshes: string[]; coveredTop: number; coveredGround: number; probes: unknown[]; glossy: unknown[]; res: number[] };
      console.log(`[${w} ${t}] captured ${r.res.join('x')}: ${r.meshes.length} meshes (${r.groundMeshes.length} ground), covered ${r.coveredTop} / ${r.coveredGround} texels, ${r.probes.length} probes, ${r.glossy.length} glossy materials, ${((Date.now() - t0) / 1000).toFixed(0)}s`);
      await o.ctx.close();
    }
  } finally { await browser.close(); srv.stop(); }
}

const f32 = (b64: string) => { const b = Buffer.from(b64, 'base64'); return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4).slice(); };

async function trace() {
  const encPath = process.env.KTX2_ENCODER;
  const { encodeToKTX2 } = (await import(encPath ? pathToFileURL(encPath).href : 'ktx2-encoder')) as { encodeToKTX2: (b: Uint8Array, o: Record<string, unknown>) => Promise<Uint8Array> };
  for (const w of worlds) {
    const spec = BAKE_WORLDS.find((s) => s.id === w)!;
    const dir = path.join(APP, 'public/art/bake', w);
    fs.mkdirSync(dir, { recursive: true });
    const mf: BakeManifest = fs.existsSync(path.join(dir, MANIFEST)) ? JSON.parse(fs.readFileSync(path.join(dir, MANIFEST), 'utf8')) : { world: w, version: 1, bakedAt: '', commit: '', tiers: {} };
    for (const t of tiers) {
      if (!fs.existsSync(capPath(w, t))) { console.log(`[${w} ${t}] no capture`); continue; }
      const c = JSON.parse(fs.readFileSync(capPath(w, t), 'utf8'));
      const [W, H] = c.res as [number, number];
      const sx = (spec.rect.maxX - spec.rect.minX) / W, sz = (spec.rect.maxZ - spec.rect.minZ) / H;
      const top = { w: W, h: H, sx, sz, data: f32(c.top) }, ground = { w: W, h: H, sx, sz, data: f32(c.ground) };
      // the control: each ground slab's centre in the ground field reads its own top (or something stacked higher), and the top field
      // is never lower than any mesh's top at its centre — a field flipped or shifted would fail most of these
      const at = (f: Float32Array, x: number, z: number) => { const i = Math.floor((x - spec.rect.minX) / sx), j = Math.floor((z - spec.rect.minZ) / sz); return i < 0 || j < 0 || i >= W || j >= H ? NaN : f[j * W + i]; };
      let gOk = 0, gN = 0, tOk = 0, tN = 0;
      for (const b of c.boxes as Array<{ min: number[]; max: number[]; ground: boolean }>) {
        const cx = (b.min[0] + b.max[0]) / 2, cz = (b.min[2] + b.max[2]) / 2;
        if (Math.min(b.max[0] - b.min[0], b.max[2] - b.min[2]) < 2 * Math.max(sx, sz)) continue;
        const tv = at(top.data, cx, cz);
        if (tv === tv) { tN++; if (tv >= b.min[1] - 0.05) tOk++; }
        if (b.ground) { const gv = at(ground.data, cx, cz); if (gv === gv) { gN++; if (gv >= b.max[1] - 0.35) gOk++; } }
      }
      console.log(`[${w} ${t}] control: ground slabs read their top at their centre ${gOk}/${gN}; the top field over every thing's foot ${tOk}/${tN}`);
      const T0 = Date.now();
      const ch = traceChannels(top, ground, TRACE, (j) => { if (j % 128 === 0) process.stdout.write(`\r[${w} ${t}] trace ${j}/${H}`); });
      process.stdout.write('\n');
      // the soft edge: the ground's light a little softer (≈ 0.5 m), the tops and walls barely
      const texel = Math.max(sx, sz);
      ch.r = blur(ch.r, W, H, Math.max(1, Math.round(0.3 / texel)));
      ch.g = blur(ch.g, W, H, 1, 2);
      ch.b = blur(ch.b, W, H, Math.max(1, Math.round(0.6 / texel)));
      // relative to the open ground: open ground stays at the world's tuned light (1); only what is hidden darkens
      const openR = openLevel(ch.r, ch.ground), openB = openLevel(ch.b, ch.ground);
      ch.r = relativeTo(ch.r, openR); ch.g = relativeTo(ch.g, openR); ch.b = relativeTo(ch.b, openB);
      console.log(`[${w} ${t}] open ground's traced light ${openR.toFixed(3)} (walls ${openB.toFixed(3)}): divided out`);
      const range = heightRange(ch.ground);
      const rgba = packRgba(ch, range);
      const png = await sharp(Buffer.from(rgba), { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
      const imageDecoder = async (b: Uint8Array) => { const { data, info } = await sharp(b).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data: new Uint8Array(data), width: info.width, height: info.height }; };
      const ktx = await encodeToKTX2(png, { isKTX2File: true, generateMipmap: true, imageDecoder, enableDebug: false, isUASTC: true, isPerceptual: false, isSetKTX2SRGBTransferFunc: false, needSupercompression: true });
      fs.writeFileSync(path.join(dir, aoFile(t)), ktx);
      // previews (scratch): the ground's light and the tops' (row 0 = minZ at the bottom, north up)
      for (const [k, arr] of [['r', ch.r], ['g', ch.g], ['b', ch.b]] as const) {
        const g8 = Buffer.alloc(W * H);
        for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) g8[(H - 1 - j) * W + i] = Math.round(Math.max(0, Math.min(1, arr[j * W + i])) * 255);
        await sharp(g8, { raw: { width: W, height: H, channels: 1 } }).png().toFile(path.join(OUT, `${w}-${t}-${k}.png`));
      }
      const probes: Array<{ id: string; x: number; y: number; z: number; size: number }> = [];
      for (const p of c.probes as Array<{ id: string; x: number; y: number; z: number; size: number; data: string }>) {
        fs.writeFileSync(path.join(dir, envFile(p.id, t)), Buffer.from(p.data, 'base64'));
        probes.push({ id: p.id, x: p.x, y: +p.y.toFixed(2), z: p.z, size: p.size });
      }
      mf.tiers[t] = { rect: spec.rect, res: [W, H], hMin: +range.hMin.toFixed(3), hRange: +range.hRange.toFixed(3), meshes: c.meshes, ground: c.groundMeshes, knobs: c.knobs, probes };
      mf.bakedAt = new Date().toISOString(); mf.commit = c.commit;
      const kb = (f: string) => (fs.statSync(path.join(dir, f)).size / 1024).toFixed(0);
      let mean = 0; for (const v of ch.r) mean += v; mean /= ch.r.length;
      console.log(`[${w} ${t}] traced in ${((Date.now() - T0) / 1000).toFixed(0)}s; ground light mean ${mean.toFixed(3)}; ${aoFile(t)} ${kb(aoFile(t))} KB; ${probes.map((p) => `${envFile(p.id, t)} ${kb(envFile(p.id, t))} KB`).join(', ')}`);
    }
    fs.writeFileSync(path.join(dir, MANIFEST), JSON.stringify(mf, null, 1) + '\n');
  }
}

if (JOB === 'capture') await capture();
else if (JOB === 'trace') await trace();
else { console.error(`unknown JOB ${JOB}`); process.exit(2); }
