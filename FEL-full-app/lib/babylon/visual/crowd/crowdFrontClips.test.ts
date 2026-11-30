// CROWD-FORGE-IDLE-1 v4 — the front-row forge rivals' own v4 cheer clips. New file; nothing existing is edited.
//   · flag off: nothing changes (the shared layout, the director's plans, the bake's only entry point);
//   · flag on: each front-row body maps to its OWN v4 cheer (and none has an idle: there is no v4 idle);
//   · no v1–v3 path anywhere; the shipped assets exist and match the pinned sha1s (and the spec folder's SHA1SUMS.txt where it exists);
//   · a real bake of each rival with its v4 cheer (NullEngine).
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LoadAssetContainerAsync, NullEngine, Scene } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { gateContainerRig } from '../../anim/rigNormalize';
import { findBone } from '../../anim/boneLookup';
import { NO_DEMO_MODEL_FLAGS, setDemoModelFlags } from '../../core/demoModels';
import { CROWD_FRONT_KEYS, CROWD_FRONT_URLS, forgeFrontOn } from './crowdFront';
import {
  FRONT_CHEER_FILES, FRONT_CHEER_SECONDS, FRONT_CHEER_SLOT, FRONT_CHEER_URLS, FRONT_IDLE_FILES, FRONT_V4_DIR,
  frontCheerUrl, frontClipSpecs, frontLayout, frontStepSeconds, loadFrontCheer,
} from './crowdFrontClips';
import { bakeBody } from './crowdBake';
import { CrowdDirector, planFor } from './crowdReact';
import { CROWD_CLIPS, layoutClips } from './crowdVat';

const APP = join(__dirname, '..', '..', '..', '..');
const PUBLIC = join(APP, 'public');
const V4_DIR = join(PUBLIC, 'models', 'crowd-forge-v4');
const SPEC = '/workspace/fel-specs/crowd-forge-idle-2026-11-10';
const sha1 = (b: Buffer): string => createHash('sha1').update(b).digest('hex');
const src = (rel: string): string => readFileSync(join(APP, rel), 'utf8');

describe('flag off (the default): nothing changes', () => {
  beforeEach(() => setDemoModelFlags(NO_DEMO_MODEL_FLAGS));
  afterEach(() => setDemoModelFlags(NO_DEMO_MODEL_FLAGS));

  it('the forge front row is off, so no v4 file is asked for', () => {
    expect(forgeFrontOn()).toBe(false);
    // the only caller of the v4 loader is bakeFront, and crowdBake runs bakeFront only behind forgeFrontOn()
    const bake = src('lib/babylon/visual/crowd/crowdBake.ts');
    expect(bake).toMatch(/const frontBake = !forgeFrontOn\(\) \? null : await bakeFront\(/);
    expect(bake.match(/loadFrontCheer\(/g)?.length).toBe(1);
    expect(src('lib/babylon/visual/crowd/crowdStands.ts')).not.toMatch(/loadFrontCheer/);
  });
  it('the shared clip list and layout are untouched', () => {
    expect(CROWD_CLIPS.find((c) => c.name === 'stand_cheer')).toMatchObject({ seconds: 1.2, loop: true });
    const a = layoutClips(), b = layoutClips(CROWD_CLIPS);
    expect(a).toEqual(b);
    expect(a.rows).toBe(Object.values(a.ranges).reduce((n, r) => n + r.frames + 1, 0));
  });
  it('a director with no hook plans exactly what planFor says', () => {
    const d = new CrowdDirector([{ home: 'standing', along: 0.2 }, { home: 'seated', along: 0.8 }]);
    d.react('stand', 1, 0, false);
    const ch = [...d.tick(1)];
    expect(ch.length).toBe(2);
    const first = planFor('stand', 'standing', false, 1)[0];
    // a standing fan's `stand` is stand_cheer × 3: it is still cheering just before 3 × 1.2 s after its start, and idle after
    const fan = ch.find((c) => c.fan === 0)!;
    expect(fan.clip).toBe(first.clip);
    expect(d.tick(fan.since + first.seconds - 0.05).find((c) => c.fan === 0)).toBeUndefined();
    expect(d.tick(fan.since + first.seconds + 0.05).find((c) => c.fan === 0)?.clip).toBe('stand_idle');
  });
  it('the step lengths pass through unchanged for the shared bodies', () => {
    for (const c of CROWD_CLIPS) expect(frontStepSeconds(c.name === FRONT_CHEER_SLOT ? 'stand_groan' : c.name, 1.7)).toBe(1.7);
  });
});

describe('flag on: each front-row rival maps to its own v4 clips', () => {
  beforeEach(() => setDemoModelFlags({ ...NO_DEMO_MODEL_FLAGS, crowdForgeFront: true }));
  afterEach(() => setDemoModelFlags(NO_DEMO_MODEL_FLAGS));

  it('the forge front row is on', () => { expect(forgeFrontOn()).toBe(true); });

  it('the four bodies, in bake order, each have their own `<body>.crowd_cheer-v4.glb` and no two share one', () => {
    expect(CROWD_FRONT_KEYS).toEqual(['halo', 'quill', 'sol', 'yara']);
    expect(FRONT_CHEER_FILES.map((f) => f.key)).toEqual([...CROWD_FRONT_KEYS]);
    CROWD_FRONT_KEYS.forEach((k, i) => {
      expect(frontCheerUrl(k)).toBe(`${FRONT_V4_DIR}/${k}.crowd_cheer-v4.glb`);
      expect(FRONT_CHEER_URLS[i]).toBe(frontCheerUrl(k));
      // and the body it animates is that same key's rival
      expect(CROWD_FRONT_URLS[i]).toMatch(new RegExp(`/${k}\\.glb$`));
    });
    expect(new Set(FRONT_CHEER_FILES.map((f) => f.url)).size).toBe(4);
    expect(frontCheerUrl('scout')).toBeUndefined();   // a Meshy back-row body has none
  });

  it('there is NO idle: no v4 idle exists for any body, so none is wired (the shared arm-less idles stay)', () => {
    expect(FRONT_IDLE_FILES).toEqual([]);
    expect(frontClipSpecs().find((c) => c.name === 'stand_idle')).toEqual(CROWD_CLIPS.find((c) => c.name === 'stand_idle'));
    expect(frontClipSpecs().find((c) => c.name === 'sit_idle')).toEqual(CROWD_CLIPS.find((c) => c.name === 'sit_idle'));
  });

  it('the front layout is the shared one with stand_cheer as the 4 s loop (120 rows), every other clip the same length', () => {
    const shared = layoutClips().ranges, own = frontLayout().ranges;
    expect(FRONT_CHEER_SLOT).toBe('stand_cheer');
    expect(own.stand_cheer.frames).toBe(120);
    expect(own.stand_cheer.seconds).toBe(FRONT_CHEER_SECONDS);
    expect(own.stand_cheer.loop).toBe(true);
    for (const c of CROWD_CLIPS) if (c.name !== 'stand_cheer') expect(own[c.name].frames).toBe(shared[c.name].frames);
    expect(frontLayout().rows).toBe(layoutClips().rows + (120 - 36));
    for (const n of ['sit_idle', 'sit_clap', 'sit_cheer', 'sit_groan', 'rise', 'stand_idle', 'stand_clap'] as const) expect(own[n].start).toBe(shared[n].start);
  });

  it('a front fan cheers whole v4 loops; everything else, and a Meshy fan, plays as planned', () => {
    expect(frontStepSeconds('stand_cheer', 1.2)).toBe(4);
    expect(frontStepSeconds('stand_cheer', 2.4)).toBe(4);
    expect(frontStepSeconds('stand_cheer', 3.6)).toBe(4);
    expect(frontStepSeconds('stand_cheer', Infinity)).toBe(Infinity);
    expect(frontStepSeconds('stand_clap', 2.4)).toBe(2.4);
    const hook = (fan: number, clip: string, planned: number): number => (fan === 0 ? frontStepSeconds(clip as never, planned) : planned);
    const run = (fan: number): { cheerEnds: number; first: string } => {
      const d = new CrowdDirector([{ home: 'standing', along: 0.2 }, { home: 'standing', along: 0.2 }], hook);
      d.react('cheer', 1, 0, false);
      let since = NaN, first = '';
      for (let t = 0; t < 1.2 && Number.isNaN(since); t += 0.01) { const c = d.tick(t).find((x) => x.fan === fan); if (c) { since = c.since; first = c.clip; } }
      if (Number.isNaN(since)) return { cheerEnds: NaN, first: '' };
      let end = NaN;
      for (let t = since; t < since + 12 && Number.isNaN(end); t += 0.01) { const c = d.tick(t).find((x) => x.fan === fan); if (c?.clip === 'stand_idle') end = t - since; }
      return { cheerEnds: end, first };
    };
    // fan 0 wears a front body (one 4 s loop); fan 1 is a Meshy fan (the planned 2 × 1.2 s). Both may sit a reaction out (the share), so only a joined fan is checked
    const f0 = run(0), f1 = run(1);
    if (!Number.isNaN(f0.cheerEnds)) { expect(f0.first).toBe('stand_cheer'); expect(f0.cheerEnds).toBeGreaterThan(3.95); expect(f0.cheerEnds).toBeLessThan(4.1); }
    if (!Number.isNaN(f1.cheerEnds)) { expect(f1.first).toBe('stand_cheer'); expect(f1.cheerEnds).toBeGreaterThan(2.35); expect(f1.cheerEnds).toBeLessThan(2.5); }
    expect(Number.isNaN(f0.cheerEnds) && Number.isNaN(f1.cheerEnds)).toBe(false);
  });

  it('crowdStands asks each fan\'s own body for its ranges and wires the hook into the director', () => {
    const s = src('lib/babylon/visual/crowd/crowdStands.ts');
    expect(s).toMatch(/const rangesOfFan = \(fan: number, b: CrowdBake\)/);
    expect(s).toMatch(/const rg = rangesOfFan\(fi, b\);/);
    expect(s).toMatch(/const r = rangesOfFan\(c\.fan, bake\)\[c\.clip\];/);
    expect(s).toMatch(/frontStepSeconds\(clip, planned\)/);
  });
});

describe('no v1–v3 clip is referenced anywhere', () => {
  const FILES = ['crowdFrontClips.ts', 'crowdBake.ts', 'crowdStands.ts', 'crowdFront.ts', 'crowdReact.ts'].map((f) => `lib/babylon/visual/crowd/${f}`);
  it('no source path names a v1, v2 or v3 file, an unversioned cheer or idle clip, or a master', () => {
    for (const f of FILES) {
      const text = src(f).split('\n').filter((l) => !/^\s*\/\//.test(l) && !/^\s*\*|^\s*\/\*\*/.test(l)).join('\n');
      expect(text, f).not.toMatch(/crowd_cheer-v[123]/);
      expect(text, f).not.toMatch(/crowd_cheer\.glb|crowd_idle_stand|master/);
      expect(text, f).not.toMatch(/forge-idle|crowd-forge-idle/);
    }
    for (const x of FRONT_CHEER_FILES) { expect(x.url).toMatch(/\.crowd_cheer-v4\.glb$/); expect(x.url).not.toMatch(/-v[123]\b/); }
  });
  it('public/ holds only the four v4 clips and their CREDITS.md', () => {
    expect(readdirSync(V4_DIR).sort()).toEqual(['CREDITS.md', ...FRONT_CHEER_FILES.map((f) => `${f.key}.crowd_cheer-v4.glb`)].sort());
  });
});

describe('the shipped assets', () => {
  it.each(FRONT_CHEER_FILES.map((f) => [f.key, f] as const))('%s: exists, its size and sha1 are the pinned ones', (_k, f) => {
    const abs = join(PUBLIC, f.url);
    expect(existsSync(abs)).toBe(true);
    expect(statSync(abs).size).toBe(f.bytes);
    expect(sha1(readFileSync(abs))).toBe(f.sha1);
  });
  it.each(FRONT_CHEER_FILES.map((f) => [f.key, f] as const))('%s: it is a clip-only GLB with the named loop (no mesh, one animation of 22 bones x TRS)', (_k, f) => {
    const b = readFileSync(join(PUBLIC, f.url));
    expect(b.toString('ascii', 0, 4)).toBe('glTF');
    const json = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12))) as { animations: { name: string; channels: unknown[] }[]; meshes?: unknown[]; skins?: unknown[] };
    expect(json.animations.map((a) => a.name)).toEqual(['crowd_cheer']);
    expect(json.animations[0].channels.length).toBe(66);
    expect(json.meshes ?? []).toEqual([]);
  });
  it('they match the spec folder\'s SHA1SUMS.txt (v4 cheer lines) where that folder is on this machine', () => {
    const sums = join(SPEC, 'SHA1SUMS.txt');
    if (!existsSync(sums)) return;
    const lines = readFileSync(sums, 'utf8').split('\n').map((l) => l.trim().split(/\s+/)).filter((p) => /^clips\/\w+\.crowd_cheer-v4\.glb$/.test(p[1] ?? ''));
    expect(lines.length).toBe(4);
    for (const [hash, file] of lines) {
      const key = file.replace(/^clips\//, '').replace(/\.crowd_cheer-v4\.glb$/, '');
      expect(FRONT_CHEER_FILES.find((f) => f.key === key)?.sha1, key).toBe(hash);
      expect(sha1(readFileSync(join(SPEC, file))), key).toBe(hash);
    }
  });
});

describe('baking a rival with its own v4 cheer (NullEngine, the real files)', () => {
  const data = (p: string): string => 'data:model/gltf-binary;base64,' + readFileSync(p).toString('base64');
  it.each(CROWD_FRONT_KEYS.map((k, i) => [k, i] as const))('%s: the cheer lands in stand_cheer, loops, moves the arms; the other clips are the shared ones', async (key, i) => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const url = CROWD_FRONT_URLS[i];
    const c = await LoadAssetContainerAsync(data(join(PUBLIC, url)), scene, { pluginExtension: '.glb' });
    gateContainerRig(c, url);
    c.addAllToScene();
    const sk = c.skeletons[0];
    const mesh = c.meshes.find((m) => !!m.skeleton && m.getTotalVertices() > 0)!;
    const shared = layoutClips();
    const plain = bakeBody(scene, sk, mesh, shared.ranges, shared.rows);
    const own = frontLayout();
    const cheer = await loadFrontCheer(scene, data(join(PUBLIC, frontCheerUrl(key)!)), sk, '.glb');
    const vat = bakeBody(scene, sk, mesh, own.ranges, own.rows, { clip: FRONT_CHEER_SLOT, specs: frontClipSpecs(), pose: (t) => cheer.pose(t) });
    cheer.dispose();
    const stride = (sk.bones.length + 1) * 16;
    expect(vat.length).toBe(stride * own.rows);
    expect(vat.every(Number.isFinite)).toBe(true);
    const row = (d: Float32Array, start: number, k = 0): Float32Array => d.subarray((start + 1 + k) * stride, (start + 2 + k) * stride);
    const same = (a: Float32Array, b: Float32Array, eps = 1e-6): boolean => a.every((v, j) => Math.abs(v - b[j]) <= eps);
    // clips before stand_cheer are baked identically to the shared bake (the override leaves no residue), and so are the ones after it
    for (const n of ['sit_idle', 'sit_clap', 'sit_cheer', 'sit_groan', 'rise', 'stand_idle', 'stand_clap'] as const) {
      for (const k of [0, 5, shared.ranges[n].frames - 1]) expect(same(row(vat, own.ranges[n].start, k), row(plain, shared.ranges[n].start, k)), `${n}@${k}`).toBe(true);
    }
    for (const n of ['stand_groan', 'sit_down'] as const) {
      for (const k of [0, shared.ranges[n].frames - 1]) expect(same(row(vat, own.ranges[n].start, k), row(plain, shared.ranges[n].start, k)), `${n}@${k}`).toBe(true);
    }
    // the cheer is a seamless loop: the wrap (last row back to the first) is an ordinary frame step
    const r = own.ranges.stand_cheer;
    const first = row(vat, r.start, 0), last = row(vat, r.start, r.frames - 1);
    const dist = (a: Float32Array, b: Float32Array): number => Array.from(a).reduce((m, v, j) => Math.max(m, Math.abs(v - b[j])), 0);
    let stepMax = 0;
    for (let k = 1; k < r.frames; k++) stepMax = Math.max(stepMax, dist(row(vat, r.start, k - 1), row(vat, r.start, k)));
    expect(dist(last, first)).toBeLessThanOrEqual(stepMax * 1.25 + 1e-6);   // the wrap is no bigger a jump than any frame to the next
    // it moves the arms: an arm bone's matrix at some frame differs from the arm-less stand_idle's (the T-pose it keeps)
    const idle = row(vat, own.ranges.stand_idle.start, 0);
    const armBones = ['LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm'].map((n) => sk.bones.indexOf(findBone(sk, n)!));
    let maxArm = 0;
    for (let k = 0; k < r.frames; k++) for (const bi of armBones) for (let j = 0; j < 16; j++) maxArm = Math.max(maxArm, Math.abs(row(vat, r.start, k)[bi * 16 + j] - idle[bi * 16 + j]));
    expect(maxArm).toBeGreaterThan(0.2);
    // the feet stay planted: the hips never leave the idle's height by more than a crouch / hop
    const hips = sk.bones.indexOf(findBone(sk, 'Hips')!);
    let maxHipY = 0;
    for (let k = 0; k < r.frames; k++) maxHipY = Math.max(maxHipY, Math.abs(row(vat, r.start, k)[hips * 16 + 13] - idle[hips * 16 + 13]));
    expect(maxHipY).toBeLessThan(0.3);
    // the pad row is a copy of the first pose
    expect(same(vat.subarray(r.start * stride, (r.start + 1) * stride), first)).toBe(true);
    scene.dispose(); engine.dispose();
  }, 90000);
});
