// A NEW CHARACTER FROM ONE SHORT FILE, ONE COMMAND (docs/MAKE-A-CHARACTER.md), on a Mac with an Apple chip or on Linux.
//   npx tsx scripts/avatar/hero-one/make.mts --setup              once: Blender as a Python module, and the free packs, each checked
//   npx tsx scripts/avatar/hero-one/make.mts <my-character.json>  check, build, judge, picture (about ten minutes)
//        --check     only check the file (a second)
//        --quick     half-size maps and no phone file or far copies, for trying looks
//        --install   when everything passed, copy the finished files into public/models/players/<name>/
// Everything it downloads or makes stays in ~/.fel-character (FEL_CHARACTER_HOME to move it), outside the project.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import * as characterNs from './character';
// a .ts beside this .mts loads as CommonJS under tsx: its exports arrive on the namespace or on its default
const { checkCharacter, report } = ((characterNs as unknown as { default?: typeof characterNs }).default ?? characterNs) as typeof characterNs;

const HERE = path.dirname(fileURLToPath(import.meta.url)), APP = path.resolve(HERE, '../../..'), HOME = process.env.FEL_CHARACTER_HOME ?? path.join(os.homedir(), '.fel-character');
const PACKS = process.env.FEL_CC0 ?? path.join(HOME, 'cc0'), PY = process.env.BLENDER_PY ?? path.join(HOME, 'py/bin/python');
const args = process.argv.slice(2), has = (f: string): boolean => args.includes(f), file = args.find((a) => !a.startsWith('--'));
const stop = (msg: string): never => { console.error(`\n${msg}`); process.exit(1); };
const SETUP = 'Run the set-up once: npx tsx scripts/avatar/hero-one/make.mts --setup';

/** The free packs: where from, the file's fingerprint, and the only parts of it that are unpacked. Licences: public/models/players/hero-one/CREDITS.md */
const SHA = { mpfb: 'c075b3e9b94b8e5556a5f03f4653602d02ea306de08126e8f55ed6dee28a2dad', system: 'b542127a8e25547c7c29c19f2d1d2adb9a664c80396ecd694095dbc8028a0107', skins02: '1613f1ef3afca53094511d26620ed7cf1d2dedc29ed3d384d60bdebe250698ae' };
const PACK: { name: keyof typeof SHA; mb: number; url: string; parts: string[]; needs: string }[] = [
  { name: 'mpfb', mb: 44, url: `https://extensions.blender.org/download/sha256:${SHA.mpfb}/add-on-mpfb-v2.0.18.zip`, parts: ['data/targets/', 'data/3dobjs/'], needs: 'data/3dobjs/base.obj' },
  { name: 'system', mb: 268, url: 'https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip', parts: ['eyebrows/', 'skins/young_african_female/'], needs: 'eyebrows/eyebrow012/eyebrow012.mhclo' },
  { name: 'skins02', mb: 73, url: 'https://files.makehumancommunity.org/asset_packs/skins02/skins02_cc0.zip', parts: ['skins/mindfront_skin_male_african_middleage/'], needs: 'skins/mindfront_skin_male_african_middleage/skin_male_african_middleage.png' },
];
const MODULES = ['bpy==5.2.6', 'numpy==2.5.5', 'scipy==1.18.1', 'numba==0.68.1', 'pillow==13.0.0'];
const UNZIP = `import sys, os, zipfile
z = zipfile.ZipFile(sys.argv[1]); out = os.path.realpath(sys.argv[2])
for i in z.infolist():
    if i.is_dir() or not i.filename.startswith(tuple(sys.argv[3:])): continue
    p = os.path.realpath(os.path.join(out, i.filename)); assert p.startswith(out + os.sep), i.filename
    os.makedirs(os.path.dirname(p), exist_ok=True); open(p, 'wb').write(z.read(i))`;

async function setup(): Promise<void> {
  const base = ['python3.13', '/opt/homebrew/bin/python3.13', 'python3'].find((p) => spawnSync(p, ['-c', 'import sys; sys.exit(sys.version_info[:2] != (3, 13))']).status === 0);
  if (!fs.existsSync(PY)) {
    if (!base) return stop('Python 3.13 is not on this computer (Blender 5.2 needs exactly that version). On a Mac: brew install python@3.13. Then run this again.');
    fs.mkdirSync(HOME, { recursive: true }); console.log('Making a Python of its own and putting Blender in it (about 400 MB, a few minutes) ...');
    if (spawnSync(base, ['-m', 'venv', path.join(HOME, 'py')], { stdio: 'inherit' }).status !== 0) stop('Python could not make its folder. See the message above.');
  }
  if (spawnSync(PY, ['-c', 'import bpy, scipy, numba, PIL']).status !== 0 && spawnSync(PY, ['-m', 'pip', 'install', '--quiet', ...MODULES], { stdio: 'inherit' }).status !== 0) stop('Blender did not install. See the message above; the usual cause is no internet, or a Python that is not 3.13.');
  for (const p of PACK) {
    const dir = path.join(PACKS, p.name); if (fs.existsSync(path.join(dir, p.needs))) { console.log(`${p.name}: already here`); continue; }
    console.log(`${p.name}: downloading ${p.mb} MB from ${new URL(p.url).host} ...`); const r = await fetch(p.url); if (!r.ok) stop(`${p.url} answered ${r.status}. Try again later.`);
    const b = Buffer.from(await r.arrayBuffer()), got = crypto.createHash('sha256').update(b).digest('hex');
    if (got !== SHA[p.name]) stop(`${p.name} is not the file this was made with (its fingerprint is ${got.slice(0, 12)}..., expected ${SHA[p.name].slice(0, 12)}...). It was not unpacked. The pack may have a new version: a person should check its licence and the result before changing the fingerprint in make.mts.`);
    fs.mkdirSync(dir, { recursive: true }); const zip = path.join(PACKS, `${p.name}.zip`); fs.writeFileSync(zip, b);
    if (spawnSync(PY, ['-I', '-c', UNZIP, zip, dir, ...p.parts], { stdio: 'inherit' }).status !== 0) stop(`${p.name} could not be unpacked.`);
    fs.unlinkSync(zip);
  }
  console.log('\nReady. Next: npx tsx scripts/avatar/hero-one/make.mts scripts/avatar/hero-one/specs/people/example.json');
}

const t0 = Date.now(), clock = (): string => { const s = Math.round((Date.now() - t0) / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
/** Run one step quietly; its whole output goes to the log, and only a failure shows the end of it. */
function step(what: string, log: string, cmd: string, a: string[], okCodes = [0]): string {
  console.log(`[${clock()}] ${what} ...`); const r = spawnSync(cmd, a, { cwd: APP, encoding: 'utf8', maxBuffer: 1 << 28 }), out = `${r.stdout ?? ''}${r.stderr ?? ''}`; fs.appendFileSync(log, `\n### ${what}\n${out}`);
  if (r.error || !okCodes.includes(r.status ?? -1)) stop(`This step stopped: ${what}.\n${r.error?.message ?? out.trim().split('\n').slice(-6).join('\n')}\nThe whole story is in ${log}. If the short file passed its check, this is a fault in the builder, not in your file.`);
  return out;
}
interface Gltf { nodes: { name?: string; mesh?: number }[]; meshes: { primitives: { indices: number }[] }[]; accessors: { count: number }[] }
function triangles(f: string): Record<string, number> { const b = fs.readFileSync(f), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as Gltf; const o: Record<string, number> = {}; for (const n of j.nodes) if (n.mesh !== undefined) o[n.name ?? '?'] = j.meshes[n.mesh].primitives.reduce((s, p) => s + j.accessors[p.indices].count / 3, 0); return o; }

interface Judge { open_cm2: number; through_cm2: number; torn: number; worst_cm: number; eye_white: number | null; fails: string[]; where: Record<string, string> }
/** Every measured rule, in plain words. Same limits as castOne.test.ts and check.py. */
function verdict(desk: string, phone: string | null, j: Judge): { ok: boolean; line: string }[] {
  const t = triangles(desk), of = (re: RegExp): number => Object.entries(t).filter(([n]) => re.test(n)).reduce((s, [, v]) => s + v, 0), all = of(/./), out: { ok: boolean; line: string }[] = [];
  const row = (ok: boolean, line: string): void => { out.push({ ok, line }); }, most = (what: string, n: number, cap: number): void => row(n <= cap, `${what}: ${n.toLocaleString('en-US')} triangles (at most ${cap.toLocaleString('en-US')})`);
  most('The whole character', all, 80000); most('Jersey', of(/^Kit_tops/), 8000); most('Shorts', of(/^Kit_shorts/), 6000); most('Shoes', of(/^Kit_shoes/), 8000); most('Hair', of(/^Hair/), 20000);
  if (phone) { most('The phone version', Object.values(triangles(phone)).reduce((a, b) => a + b, 0), 29062); const b = fs.statSync(phone).size; row(b <= 2236296, `The phone file: ${(b / 1048576).toFixed(2)} MB (at most 2.13)`); }
  const at = (k: string): string => (j.where[k] ? ` Worst: ${j.where[k]}.` : '');
  row(!j.fails.includes('open_cm2'), `Clothes and skin closed in every pose: ${j.open_cm2} cm2 of inside showing (at most 6).${at('open_cm2')}`); row(!j.fails.includes('through_cm2'), `Skin stays under the clothes: ${j.through_cm2} cm2 comes through (at most 4).${at('through_cm2')}`);
  row(!j.fails.includes('torn'), `Nothing tears when he or she moves: ${j.torn} torn edges; the longest stretch is ${j.worst_cm} cm (at most 20)`); row(!j.fails.includes('no_normal'), 'Every part has its surface detail'); row(!j.fails.includes('eye_white'), j.eye_white === null ? 'The white of the eyes could not be read: look at the face picture' : `The white of the eyes shows: ${Math.round(j.eye_white * 100)}% (at least 20)`);
  return out;
}
const text = (s: string, w: number, h: number, size: number, colour: string): Buffer => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><text x="12" y="${h * 0.7}" font-family="Helvetica, Arial, DejaVu Sans, sans-serif" font-size="${size}" fill="${colour}">${s.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text></svg>`);

async function sheet(name: string, dir: string, log: string, desk: string, phone: string | null, checks: { ok: boolean; line: string }[]): Promise<string> {
  const px = has('--quick') ? 380 : 480, shot = (f: string, out: string, views: string, pose = 'rest'): string => { const p = path.join(dir, out); step(`Taking pictures: ${out.replace('.jpg', '')}`, log, PY, ['-P', path.join(HERE, 'preview.py'), f, p, '--views', views, '--px', String(px), '--pose', pose, '--spp', '16']); return p; };
  const poses = path.join(HERE, 'poses.json'), rows: [string, string][] = [['Face, side, waist, whole', shot(desk, 'desktop.jpg', 'face,side,waist,full')], ['Moving: run, jump shot, dunk, guard', '']];
  const move = [shot(desk, 'run.jpg', 'full', `${poses}#run@0.3`), shot(desk, 'shot.jpg', 'full', `${poses}#jumpshot@0.45`), shot(desk, 'dunk.jpg', 'full', `${poses}#dunk_finish_tomahawk@0.45`), shot(desk, 'guard.jpg', 'full', `${poses}#bball_mc_defend_stance@0.5`)];
  if (phone) rows.push(['The phone version', shot(phone, 'phone.jpg', 'face,side,waist,full')]);
  const W = px * 4, head = 56, bits: sharp.OverlayOptions[] = [], line = 26; let y = head; bits.push({ input: text(`${name}: ${checks.every((c) => c.ok) ? 'passed every check' : 'NOT READY, see the red lines'}`, W, head, 30, '#111'), left: 0, top: 0 });
  for (const [label, f] of rows) {
    bits.push({ input: text(label, W, 34, 18, '#444'), left: 0, top: y }); y += 34; let h = 0;
    if (f) { const im = await sharp(f).resize({ width: W }).toBuffer({ resolveWithObject: true }); bits.push({ input: im.data, left: 0, top: y }); h = im.info.height; }
    else for (const [i, m] of move.entries()) { const im = await sharp(m).resize({ width: px }).toBuffer({ resolveWithObject: true }); bits.push({ input: im.data, left: i * px, top: y }); h = Math.max(h, im.info.height); }
    y += h;
  }
  for (const c of checks) { bits.push({ input: text(`${c.ok ? 'OK' : 'FIX'}   ${c.line}`, W, line, 16, c.ok ? '#1d5c2f' : '#b3261e'), left: 0, top: y }); y += line; }
  const out = path.join(dir, `${name}-sheet.jpg`); await sharp({ create: { width: W, height: y + 12, channels: 3, background: '#f2f0ec' } }).composite(bits).jpeg({ quality: 88 }).toFile(out); return out;
}

async function main(): Promise<void> {
  if (has('--setup')) return setup();
  if (!file) return stop('Say which character to make, for example:\n  npx tsx scripts/avatar/hero-one/make.mts scripts/avatar/hero-one/specs/people/example.json');
  if (!fs.existsSync(file)) return stop(`There is no file ${file}.`);
  const c = checkCharacter(fs.readFileSync(file, 'utf8')); console.log(report(file, c)); if (!c.full) process.exit(1); if (has('--check')) return;
  if (!fs.existsSync(PY)) stop(`Blender is not set up on this computer (looked for ${PY}). ${SETUP}`);
  const gone = PACK.filter((p) => !fs.existsSync(path.join(PACKS, p.name, p.needs))); if (gone.length) stop(`These free packs are missing from ${PACKS}: ${gone.map((p) => p.name).join(', ')}. ${SETUP}`);
  const id = String(c.full.id), name = id.replace(/_/g, '-'), dir = path.join(HOME, 'made', name), work = path.join(HOME, 'work'), log = path.join(dir, 'log.txt'), quick = has('--quick'); fs.mkdirSync(dir, { recursive: true }); fs.mkdirSync(work, { recursive: true }); fs.writeFileSync(log, '');
  const full = path.join(dir, 'full-spec.json'); fs.writeFileSync(full, JSON.stringify(c.full, null, 1)); const desk = path.join(dir, `${name}.glb`), raw = path.join(work, `${id}.phone.glb`), phone = path.join(dir, `${name}.mobile.glb`);
  step(`Building ${name}: body, clothes, face, skin, hair`, log, PY, ['-P', path.join(HERE, 'build.py'), '--who', full, '--data', PACKS, '--work', work, '--out', desk, ...(quick ? ['--quick'] : ['--phone', raw])]);
  if (!quick) { step('Packing the phone version', log, 'npx', ['tsx', path.join(HERE, 'phone.mts'), raw, phone]); for (const f of [desk, phone]) step(`Making the finer skeleton${f === phone ? ' for the phone' : ''}`, log, PY, ['-P', path.join(HERE, '../rig/onto.py'), f, f.replace(/\.glb$/, '.rig.glb'), '--who', full, '--data', PACKS]); step('Making the far copies', log, 'npx', ['tsx', 'scripts/art/lod-build.mts', desk, dir]); }
  const judge = path.join(work, `${id}.judge.json`); step('Checking 48 poses from the game', log, PY, ['-P', path.join(HERE, 'check.py'), desk, '--json', judge], [0, 1]);
  const faces = [desk, ...(quick ? [] : [raw])].map((f, i) => { const out = path.join(work, `${id}.shapes${i}.json`); step(`Checking the face shapes${i ? ' on the phone version' : ''}`, log, PY, ['-P', path.join(HERE, 'check.py'), f, '--shapes', '--json', out], [0, 1]); return (JSON.parse(fs.readFileSync(out, 'utf8')) as { fails: string[] }).fails; });
  const checks = [...verdict(desk, quick ? null : phone, JSON.parse(fs.readFileSync(judge, 'utf8')) as Judge), { ok: faces.every((f) => !f.length), line: `The face keeps its shape at both ends of every slider and with several on${faces.some((f) => f.length) ? `: ${[...new Set(faces.flat())].join(', ')}` : ''}` }], pic = await sheet(name, dir, log, desk, quick ? null : raw, checks), bad = checks.filter((x) => !x.ok);
  console.log(`\n${checks.map((x) => `${x.ok ? 'OK ' : 'FIX'}  ${x.line}`).join('\n')}\n\n${bad.length ? `${name} is built but NOT ready: ${bad.length} to fix.` : `${name} is built and passed every check.`} Took ${clock()}.\nLook at the picture before anything else: ${pic}`);
  if (bad.length) process.exit(1);
  if (has('--install')) {
    if (quick) stop('--install needs the full build. Run it again without --quick.');
    const to = path.join(APP, c.full.role === 'opponent' ? 'public/models/rivals-one' : 'public/models/players', name), src = JSON.parse(fs.readFileSync(file, 'utf8')) as unknown; fs.mkdirSync(to, { recursive: true });
    for (const f of [`${name}.glb`, `${name}.mobile.glb`, `${name}.rig.glb`, `${name}.mobile.rig.glb`, `${name}.lod1.glb`, `${name}.lod2.glb`, `${name}.lod3.glb`]) fs.copyFileSync(path.join(dir, f), path.join(to, f));
    for (const f of fs.readdirSync(dir).filter((q) => /\.clean\w*\.webp$/.test(q))) fs.copyFileSync(path.join(dir, f), path.join(to, f));
    fs.writeFileSync(path.join(to, 'made.json'), `${JSON.stringify(src, null, 2)}\n`); fs.writeFileSync(path.join(to, 'CREDITS.md'), `# ${name}\n\nMade by scripts/avatar/hero-one/make.mts from made.json beside this file. An invented adult, nobody's likeness.\nEvery source is CC0 and is the same as the finished woman's: public/models/players/cast-one/CREDITS.md\n`);
    step('Recording the far copies', log, 'npx', ['tsx', 'scripts/art/lod-build.mts', '--finished']); console.log(`Installed in ${to}. It is not in the game yet: see "Putting them in the game" in docs/MAKE-A-CHARACTER.md.`);
  }
}
main().catch((e: Error) => stop(`Something unexpected: ${e.message}`));
