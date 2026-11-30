// CROWD-FORGE-IDLE-1 v4 body set — the front-row forge rivals' own idle, clap, seated idle and seated clap, and each body's own seat drop.
// New file; nothing existing is edited. It checks:
//   · the manifest: sixteen clip-only files (4 bodies × idle, clap, seated, seated clap), each pinned, shipped, and equal to the spec folder's
//     NOTES.md, SHA1SUMS.txt and qc-v4set.json where that folder is on this machine; no groan anywhere;
//   · the layout and the step lengths (pure), and the flag-off promise (the shared layout, clips and plans are untouched);
//   · the per-body seat drop in the seated clip keys (the one SEAT_DROP 0.42 stays for every other body);
//   · a real bake of each rival with its four set clips and its cheer (NullEngine).
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LoadAssetContainerAsync, Matrix, NullEngine, Scene } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { gateContainerRig } from '../../anim/rigNormalize';
import { findBone } from '../../anim/boneLookup';
import { NO_DEMO_MODEL_FLAGS, setDemoModelFlags } from '../../core/demoModels';
import { CROWD_FRONT_KEYS, CROWD_FRONT_URLS, forgeFrontOn } from './crowdFront';
import { FRONT_CHEER_SLOT, FRONT_V4_DIR, frontClipSpecs, frontLayout, frontStepSeconds, loadFrontCheer, frontCheerUrl } from './crowdFrontClips';
import {
  FRONT_SET_CLIPS, FRONT_SET_DIR, FRONT_SET_FILES, FRONT_SET_SECONDS, FRONT_SET_SLOT, FRONT_SET_SLOTS,
  frontSetFilesFor, frontSetLayout, frontSetSpecs, frontSetStepSeconds, loadFrontSet,
} from './crowdFrontSet';
import { SEAT_DROP, SEAT_DROP_BY_BODY, crowdClipKeys, seatDropFor } from './crowdClips';
import { bakeBody } from './crowdBake';
import { CrowdDirector, planFor } from './crowdReact';
import { CROWD_CLIPS, layoutClips, type CrowdClipName } from './crowdVat';

const APP = join(__dirname, '..', '..', '..', '..');
const PUBLIC = join(APP, 'public');
const SET_DIR = join(PUBLIC, 'models', 'crowd-forge-v4set');
const SPEC = '/workspace/fel-specs/crowd-forge-idle-2026-11-10';
const sha1 = (b: Buffer): string => createHash('sha1').update(b).digest('hex');
const src = (rel: string): string => readFileSync(join(APP, rel), 'utf8');
const code = (rel: string): string => src(rel).split('\n').filter((l) => !/^\s*\/\//.test(l) && !/^\s*\*|^\s*\/\*\*/.test(l)).join('\n');
const BODIES = ['halo', 'quill', 'sol', 'yara'] as const;
const SEATED = ['sit_idle', 'sit_clap', 'sit_cheer', 'sit_groan', 'rise', 'sit_down'] as const;

describe('flag off (the default): nothing changes', () => {
  it('the flag is off, and the shared layout and clips are the ones before the set', () => {
    expect(forgeFrontOn()).toBe(false);
    const l = layoutClips();
    expect(l.rows).toBe(484);
    expect(CROWD_CLIPS.find((c) => c.name === 'stand_clap')?.seconds).toBe(1.2);
    expect(CROWD_CLIPS.find((c) => c.name === 'sit_clap')?.seconds).toBe(1.2);
    expect(CROWD_CLIPS.find((c) => c.name === 'stand_idle')?.seconds).toBe(3);
    expect(CROWD_CLIPS.find((c) => c.name === 'sit_idle')?.seconds).toBe(3);
    expect(CROWD_CLIPS.map((c) => c.seconds)).toEqual([3, 1.2, 1.6, 1.8, 0.6, 3, 1.2, 1.2, 1.6, 0.6]);
  });
  it('the set is loaded in one place, behind bakeFront (which only runs under the flag), and crowdStands never loads it', () => {
    const bake = code('lib/babylon/visual/crowd/crowdBake.ts');
    expect(bake.match(/loadFrontSet\(/g)?.length).toBe(1);
    expect(bake).toMatch(/async function bakeFront\(/);
    expect(bake.indexOf('loadFrontSet(')).toBeGreaterThan(bake.indexOf('async function bakeFront('));
    expect(bake.match(/forgeFrontOn\(\)/g)?.length ?? 0).toBeGreaterThanOrEqual(1);
    expect(code('lib/babylon/visual/crowd/crowdStands.ts')).not.toMatch(/loadFrontSet/);
  });
  it('the Meshy back row bakes with the one SEAT_DROP 0.42 (no seatDrop override)', () => {
    const bake = code('lib/babylon/visual/crowd/crowdBake.ts');
    // every bakeBody call that is not a front-row one passes no seatDrop; the front-row calls pass this body's own
    expect(bake.match(/seatDrop/g)?.length).toBeGreaterThan(0);
    expect(bake).toMatch(/seatDropFor\(CROWD_FRONT_KEYS\[i\]\)/);
    expect(SEAT_DROP).toBe(0.42);
  });
  it('bakeFront bakes each front body with its own set, its own layout and its own drop, and lets the set go afterwards', () => {
    const bake = code('lib/babylon/visual/crowd/crowdBake.ts');
    const front = bake.slice(bake.indexOf('async function bakeFront('), bake.indexOf('function adoptMaterial('));
    expect(front).toMatch(/loadFrontSet\(scene, CROWD_FRONT_KEYS\[i\], sk\)/);
    expect(front).toMatch(/const slots = \[\.\.\.\(cheer \? \[FRONT_CHEER_SLOT\] : \[\]\), \.\.\.set\.slots\];/);
    expect(front).toMatch(/const own = set\.slots\.length \? frontSetLayout\(slots\) : cheer \? frontLayout\(\) : null;/);
    expect(front).toMatch(/specs: set\.slots\.length \? frontSetSpecs\(slots\) : frontClipSpecs\(\)/);
    expect(front).toMatch(/also: set\.poses, seatDrop, seatTune \}\)/);
    expect(front).toMatch(/bakeBody\(scene, sk, mesh, ranges, rows, \{ specs: CROWD_CLIPS, seatDrop, seatTune \}\)/);
    expect(front).toMatch(/set\.dispose\(\);/);
    expect(front).toMatch(/front\.push\(own \? \{ parts, ranges: own\.ranges \} : \{ parts \}\)/);   // the body's own ranges reach the stands (rangesOfFan)
  });
  it('a shared plan is what it was: the idles and one-shots of the planner are untouched', () => {
    expect(planFor('cheer', 'seated', true).map((p) => [p.clip, p.seconds])).toEqual([['sit_clap', 1.2]]);
    expect(planFor('stand', 'seated', true).map((p) => [p.clip, p.seconds])).toEqual([['sit_clap', 2.4]]);
    expect(planFor('groan', 'standing', false).map((p) => [p.clip, p.seconds])).toEqual([['stand_groan', 1.6]]);
  });
});

describe('the manifest: sixteen clip-only files, no groan', () => {
  it('four bodies, four clips each, in clip then body order, each at its own `<body>.<clip>-v4.glb` under crowd-forge-v4set', () => {
    expect(FRONT_SET_FILES.length).toBe(16);
    expect(FRONT_SET_CLIPS).toEqual(['crowd_idle', 'crowd_clap', 'crowd_seated', 'crowd_seated_clap']);
    expect(FRONT_SET_DIR).toBe('/models/crowd-forge-v4set');
    expect(FRONT_SET_DIR).not.toBe(FRONT_V4_DIR);   // the cheers' own folder (a test pins what it holds) is left alone
    expect(FRONT_SET_FILES.map((f) => `${f.clip}:${f.key}`)).toEqual(FRONT_SET_CLIPS.flatMap((c) => BODIES.map((b) => `${c}:${b}`)));
    for (const f of FRONT_SET_FILES) {
      expect(f.url).toBe(`${FRONT_SET_DIR}/${f.key}.${f.clip}-v4.glb`);
      expect(f.slot).toBe(FRONT_SET_SLOT[f.clip]);
      expect(f.sha1).toMatch(/^[0-9a-f]{40}$/);
      expect(f.bytes).toBeGreaterThan(100000);
    }
    expect(new Set(FRONT_SET_FILES.map((f) => f.url)).size).toBe(16);
    expect(new Set(FRONT_SET_FILES.map((f) => f.sha1)).size).toBe(16);
    expect([...BODIES]).toEqual([...CROWD_FRONT_KEYS]);
  });
  it('the slots: idle, clap, seated and seated clap fill stand_idle, stand_clap, sit_idle, sit_clap; the cheer is not in the set', () => {
    expect(FRONT_SET_SLOT).toEqual({ crowd_idle: 'stand_idle', crowd_clap: 'stand_clap', crowd_seated: 'sit_idle', crowd_seated_clap: 'sit_clap' });
    expect([...FRONT_SET_SLOTS]).toEqual(['stand_idle', 'stand_clap', 'sit_idle', 'sit_clap']);
    for (const k of CROWD_FRONT_KEYS) expect(frontSetFilesFor(k).map((f) => f.slot)).toEqual(['stand_idle', 'stand_clap', 'sit_idle', 'sit_clap']);
    expect(frontSetFilesFor('scout')).toEqual([]);   // a Meshy back-row body has none
  });
  it('NO groan is wired: no file, no slot, no path (and nothing from the rejected-groan folder), in the manifest or in any source', () => {
    for (const f of FRONT_SET_FILES) { expect(f.url).not.toMatch(/groan/i); expect(f.slot).not.toMatch(/groan/); }
    expect(FRONT_SET_SLOTS.some((s) => /groan/.test(s))).toBe(false);
    for (const f of ['crowdFrontSet.ts', 'crowdFrontClips.ts', 'crowdBake.ts', 'crowdStands.ts', 'crowdFront.ts', 'crowdClips.ts', 'crowdVat.ts']) {
      const text = code(`lib/babylon/visual/crowd/${f}`);
      expect(text, f).not.toMatch(/groan-v4|crowd_groan|v4set-rejected|rejected-groan/);
      expect(text, f).not.toMatch(/crowd-forge-idle|forge-idle|master|src-copies|skinned\//);
    }
  });
  it('the shipped folder holds exactly the sixteen clips and their CREDITS.md', () => {
    expect(readdirSync(SET_DIR).sort()).toEqual(['CREDITS.md', ...FRONT_SET_FILES.map((f) => `${f.key}.${f.clip}-v4.glb`)].sort());
    expect(readFileSync(join(SET_DIR, 'CREDITS.md'), 'utf8')).toMatch(/rejected groan clips/);
  });
  it.each(FRONT_SET_FILES.map((f) => [`${f.key} ${f.clip}`, f] as const))('%s: exists, its size and sha1 are the pinned ones', (_n, f) => {
    const abs = join(PUBLIC, f.url);
    expect(existsSync(abs)).toBe(true);
    expect(statSync(abs).size).toBe(f.bytes);
    expect(sha1(readFileSync(abs))).toBe(f.sha1);
  });
  it.each(FRONT_SET_FILES.map((f) => [`${f.key} ${f.clip}`, f] as const))('%s: a clip-only GLB with the named 4 s loop (no mesh, 22 bones × TRS, 121 keys)', (_n, f) => {
    const b = readFileSync(join(PUBLIC, f.url));
    expect(b.toString('ascii', 0, 4)).toBe('glTF');
    const json = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12))) as {
      animations: { name: string; channels: unknown[]; samplers: { input: number }[] }[]; accessors: { count: number }[]; meshes?: unknown[]; skins?: unknown[];
    };
    expect(json.animations.map((a) => a.name)).toEqual([f.clip]);
    expect(json.animations[0].channels.length).toBe(66);
    expect(json.animations[0].samplers.every((s) => json.accessors[s.input].count === 121)).toBe(true);
    expect(json.meshes ?? []).toEqual([]);
    expect(json.skins ?? []).toEqual([]);
  });
  it('they match the spec folder where it is on this machine: SHA1SUMS.txt, NOTES.md "v4 body set", qc-v4set.json (all 22 bones keyed, exact loops)', () => {
    if (!existsSync(SPEC)) return;
    // SHA1SUMS.txt
    const sums = new Map<string, string>(readFileSync(join(SPEC, 'SHA1SUMS.txt'), 'utf8').split('\n').map((l) => l.trim().split(/\s+/)).filter((p) => p.length === 2).map(([h, f]) => [f, h]));
    for (const f of FRONT_SET_FILES) {
      const rel = `clips/${f.key}.${f.clip}-v4.glb`;
      expect(sums.get(rel), rel).toBe(f.sha1);
      expect(sha1(readFileSync(join(SPEC, rel))), rel).toBe(f.sha1);
    }
    // NOTES.md: "**crowd_idle-v4**" then "| body | offset | clip-only bytes | clip-only sha1 | ..." rows
    const notes = readFileSync(join(SPEC, 'NOTES.md'), 'utf8');
    const part = notes.slice(notes.indexOf('## v4 body set'));
    for (const clip of FRONT_SET_CLIPS) {
      const from = part.indexOf(`**${clip}-v4**`);
      expect(from, clip).toBeGreaterThan(0);
      const rows = part.slice(from).split('\n').slice(0, 12).filter((l) => /^\| (halo|quill|sol|yara) \|/.test(l)).map((l) => l.split('|').map((c) => c.trim()));
      expect(rows.length, clip).toBe(4);
      for (const r of rows) {
        const f = FRONT_SET_FILES.find((x) => x.key === r[1] && x.clip === clip)!;
        expect(Number(r[3].replace(/,/g, '')), `${clip} ${r[1]} bytes`).toBe(f.bytes);
        expect(r[4], `${clip} ${r[1]} sha1`).toBe(f.sha1);
      }
    }
    // qc-v4set.json
    const qc = JSON.parse(readFileSync(join(SPEC, 'qc', 'qc-v4set.json'), 'utf8')) as Record<string, Record<string, { all_22_bones_keyed: boolean; loop_ok: boolean; bones_with_rotation_keys: number; file: string }>>;
    for (const f of FRONT_SET_FILES) {
      const q = qc[f.key]?.[f.clip.replace(/^crowd_/, '')];
      expect(q, `${f.key} ${f.clip}`).toBeDefined();
      expect(q.all_22_bones_keyed).toBe(true);
      expect(q.loop_ok).toBe(true);
      expect(q.bones_with_rotation_keys).toBe(22);
      expect(q.file).toMatch(new RegExp(`${f.key}\\.${f.clip}-v4\\.glb$`));
    }
  });
});

describe('the layout: five 4 s loops on a front body (the cheer and the four set clips)', () => {
  it('every slot is 120 rows and a loop; every other clip keeps its frame count; later clips move down by the extra rows', () => {
    const shared = layoutClips(), all = frontSetLayout(['stand_cheer', ...FRONT_SET_SLOTS]);
    for (const n of ['stand_cheer', ...FRONT_SET_SLOTS] as const) {
      expect(all.ranges[n].frames, n).toBe(120);
      expect(all.ranges[n].seconds, n).toBe(FRONT_SET_SECONDS);
      expect(all.ranges[n].loop, n).toBe(true);
    }
    for (const c of CROWD_CLIPS) if (c.name !== 'stand_cheer' && !FRONT_SET_SLOTS.includes(c.name)) expect(all.ranges[c.name].frames, c.name).toBe(shared.ranges[c.name].frames);
    const extra = (120 - 36) + (120 - 90) * 2 + (120 - 36) * 2;
    expect(all.rows).toBe(shared.rows + extra);
    // ranges tile the texture without a gap or an overlap (a pad row, then the content)
    let at = 0;
    for (const c of CROWD_CLIPS) { expect(all.ranges[c.name].start, c.name).toBe(at); at += 1 + all.ranges[c.name].frames; }
    expect(at).toBe(all.rows);
  });
  it('the cheer alone is the existing v4 front layout (the set adds nothing without a clip); no clips is the shared layout', () => {
    expect(frontSetLayout(['stand_cheer'])).toEqual(frontLayout());
    expect(frontSetLayout([])).toEqual(layoutClips());
    expect(frontSetSpecs(['stand_cheer'])).toEqual(frontClipSpecs());
    expect(frontSetSpecs([])).toEqual(CROWD_CLIPS);
  });
  it('a slot that failed to load stays at its shared length; a non-slot clip (a groan, a rise) is never made a 4 s loop', () => {
    const l = frontSetLayout(['stand_cheer', 'sit_idle', 'sit_clap', 'stand_idle']);   // no stand_clap
    expect(l.ranges.stand_clap.seconds).toBe(1.2);
    expect(l.ranges.stand_idle.seconds).toBe(4);
    const bad = frontSetSpecs(['sit_groan', 'stand_groan', 'rise', 'sit_down', 'sit_cheer']);
    expect(bad).toEqual(CROWD_CLIPS);
  });
  it('the same slots give the same layout object (the layout is memoised)', () => {
    expect(frontSetLayout(['stand_cheer', ...FRONT_SET_SLOTS])).toBe(frontSetLayout(['stand_cheer', ...FRONT_SET_SLOTS]));
  });
});

describe('flag on: the director lets a front fan finish whole 4 s loops of its applause', () => {
  beforeEach(() => setDemoModelFlags({ ...NO_DEMO_MODEL_FLAGS, crowdForgeFront: true }));
  afterEach(() => setDemoModelFlags(NO_DEMO_MODEL_FLAGS));
  const full = frontSetLayout(['stand_cheer', ...FRONT_SET_SLOTS]).ranges;

  it('claps are rounded to whole loops (at least one); idles, held-forever, one-shots and the shared ranges are as planned', () => {
    expect(frontSetStepSeconds('stand_clap', 1.2, full)).toBe(4);
    expect(frontSetStepSeconds('stand_clap', 2.4, full)).toBe(4);
    expect(frontSetStepSeconds('sit_clap', 2.4, full)).toBe(4);
    expect(frontSetStepSeconds('sit_clap', 6.1, full)).toBe(8);
    expect(frontSetStepSeconds('stand_clap', Infinity, full)).toBe(Infinity);
    expect(frontSetStepSeconds('stand_idle', 3, full)).toBe(3);
    expect(frontSetStepSeconds('sit_idle', 3, full)).toBe(3);
    for (const n of ['sit_cheer', 'sit_groan', 'stand_groan', 'rise', 'sit_down', 'stand_cheer'] as const) expect(frontSetStepSeconds(n, 1.7, full), n).toBe(1.7);
    const shared = layoutClips().ranges;
    expect(frontSetStepSeconds('stand_clap', 2.4, shared)).toBe(2.4);   // a body that did not load the clap
    expect(frontSetStepSeconds('sit_clap', 2.4, undefined)).toBe(2.4);   // a Meshy fan
    expect(frontSetStepSeconds('sit_clap', 2.4, frontSetLayout(['sit_idle']).ranges)).toBe(2.4);
  });
  it('the cheer rule is untouched (frontStepSeconds), and the two rules compose in the stands hook', () => {
    expect(frontStepSeconds('stand_cheer', 2.4)).toBe(4);
    expect(frontStepSeconds('stand_clap', 2.4)).toBe(2.4);
    expect(frontSetStepSeconds('stand_cheer', frontStepSeconds('stand_cheer', 2.4), full)).toBe(4);
    expect(frontSetStepSeconds('sit_clap', frontStepSeconds('sit_clap', 2.4), full)).toBe(4);
    const s = src('lib/babylon/visual/crowd/crowdStands.ts');
    expect(s).toMatch(/frontStepSeconds\(clip, planned\)/);
    expect(s).toMatch(/frontSetStepSeconds\(clip, frontStepSeconds\(clip, planned\), own\)/);
    expect(s).toMatch(/const rangesOfFan = \(fan: number, b: CrowdBake\)/);
  });
  it('a reduced-motion seated front fan holds its seated clap for one whole 4 s loop; a Meshy fan plays the planned 1.2 s', () => {
    // even fans wear a front body (the hook asks their own ranges), odd fans are Meshy; only the fans that joined the reaction are checked
    const hook = (fan: number, clip: string, planned: number): number => (fan % 2 === 0 ? frontSetStepSeconds(clip as never, frontStepSeconds(clip as never, planned), full) : planned);
    const d = new CrowdDirector(Array.from({ length: 80 }, () => ({ home: 'seated' as const, along: 0.2 })), hook);
    d.react('cheer', 1, 0, true);
    const since = new Map<number, number>(), ends = new Map<number, number>();
    for (let t = 0; t < 14; t += 0.01) for (const c of d.tick(t)) {
      if (c.clip === 'sit_clap' && !since.has(c.fan)) since.set(c.fan, c.since);
      if (c.clip === 'sit_idle' && since.has(c.fan) && !ends.has(c.fan)) ends.set(c.fan, t - since.get(c.fan)!);
    }
    const front = [...ends].filter(([f]) => f % 2 === 0).map(([, v]) => v), meshy = [...ends].filter(([f]) => f % 2 === 1).map(([, v]) => v);
    expect(front.length).toBeGreaterThan(0);
    expect(meshy.length).toBeGreaterThan(0);
    for (const v of front) { expect(v).toBeGreaterThan(3.95); expect(v).toBeLessThan(4.1); }
    for (const v of meshy) { expect(v).toBeGreaterThan(1.15); expect(v).toBeLessThan(1.3); }
  });
});

describe('the per-body seat drop', () => {
  const drops: Record<string, number> = { halo: 0.3533, quill: 0.3558, sol: 0.3766, yara: 0.345 };
  const hipsOf = (name: CrowdClipName, drop?: number): { t: number; y: number }[] => {
    return crowdClipKeys(name, drop).map((k) => ({ t: k.t, y: k.hipsY ?? 0 }));
  };
  it('the table is the four measured drops (metres); every other key, and anything inherited, falls back to the one SEAT_DROP 0.42', () => {
    expect(SEAT_DROP_BY_BODY).toEqual(drops);
    for (const [k, v] of Object.entries(drops)) expect(seatDropFor(k)).toBe(v);
    for (const k of ['scout', 'rook', '', 'constructor', 'toString', '__proto__']) expect(seatDropFor(k)).toBe(SEAT_DROP);
    expect(SEAT_DROP).toBe(0.42);
    for (const k of CROWD_FRONT_KEYS) expect(Math.abs(seatDropFor(k) - SEAT_DROP)).toBeLessThan(0.08);
  });
  it('the keys of every shared clip are unchanged when no drop is passed (the Meshy back row), and an explicit SEAT_DROP is the same', () => {
    for (const c of CROWD_CLIPS) {
      expect(JSON.stringify(crowdClipKeys(c.name, SEAT_DROP)), c.name).toBe(JSON.stringify(crowdClipKeys(c.name)));
    }
  });
  it('a drop does not leak: after a body\'s keys are built, the next default build is the 0.42 one', () => {
    const before = JSON.stringify(crowdClipKeys('sit_idle'));
    crowdClipKeys('sit_idle', 0.3533); crowdClipKeys('rise', 0.3766);
    expect(JSON.stringify(crowdClipKeys('sit_idle'))).toBe(before);
    expect(() => crowdClipKeys('sit_idle', 0.3533)).not.toThrow();
  });
  it.each(BODIES.map((b) => [b, drops[b]] as const))('%s: the seated keys sit that body %s m below standing (sit_idle at -drop; rise and sit_down meet it at both ends)', (_b, d) => {
    const idle = hipsOf('sit_idle', d);
    expect(idle.length).toBeGreaterThan(0);
    for (const p of idle) expect(Math.abs(p.y + d)).toBeLessThan(0.03);   // -drop, plus the small breathing bob
    const rise = hipsOf('rise', d), down = hipsOf('sit_down', d);
    expect(rise[0].y).toBeCloseTo(-d, 4);
    expect(rise[rise.length - 1].y).toBeCloseTo(0, 4);
    expect(down[0].y).toBeCloseTo(0, 4);
    expect(down[down.length - 1].y).toBeCloseTo(-d, 4);
    // the middle key is 0.2 m above the seated height (the cheer perch; -0.22 at 0.42)
    const midOf = (ks: { t: number; y: number }[]): number => ks.find((p) => p.y < -0.05 && p.y > -(d - 0.05)) ? ks.find((p) => p.y < -0.05 && p.y > -(d - 0.05))!.y : NaN;
    if (!Number.isNaN(midOf(rise))) expect(midOf(rise)).toBeCloseTo(-d + 0.2, 3);
  });
  it('the 0.42 clips still start and end at their old heights', () => {
    expect(hipsOf('rise')[0].y).toBeCloseTo(-SEAT_DROP, 4);
    expect(hipsOf('sit_down').at(-1)!.y).toBeCloseTo(-SEAT_DROP, 4);
  });
  it('sit_cheer and sit_groan follow the body: their rest height is that body\'s, not 0.42', () => {
    for (const n of ['sit_cheer', 'sit_groan'] as const) {
      const a = hipsOf(n, 0.3533), b = hipsOf(n, 0.3766);
      expect(a.length).toBe(b.length);
      a.forEach((p, i) => expect(b[i].y - p.y, `${n}@${i}`).toBeCloseTo(-(0.3766 - 0.3533), 4));
    }
  });
});

describe('baking a rival with its own v4 set, cheer and seat drop (NullEngine, the real files)', () => {
  const data = (p: string): string => 'data:model/gltf-binary;base64,' + readFileSync(p).toString('base64');
  it.each(CROWD_FRONT_KEYS.map((k, i) => [k, i] as const))('%s: each set clip lands in its slot as a seamless loop that moves the arms; the seated clips sit at the body\'s drop', async (key, i) => {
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
    const cheer = await loadFrontCheer(scene, data(join(PUBLIC, frontCheerUrl(key)!)), sk, '.glb');
    const set = await loadFrontSet(scene, key, sk, (f) => data(join(PUBLIC, f.url)), '.glb');
    expect(set.slots).toEqual(['stand_idle', 'stand_clap', 'sit_idle', 'sit_clap']);
    const slots: CrowdClipName[] = [FRONT_CHEER_SLOT, ...set.slots];
    const own = frontSetLayout(slots);
    const drop = seatDropFor(key);
    const vat = bakeBody(scene, sk, mesh, own.ranges, own.rows, { clip: FRONT_CHEER_SLOT, specs: frontSetSpecs(slots), pose: (t) => cheer.pose(t), also: set.poses, seatDrop: drop });
    const dropless = bakeBody(scene, sk, mesh, own.ranges, own.rows, { clip: FRONT_CHEER_SLOT, specs: frontSetSpecs(slots), pose: (t) => cheer.pose(t), also: set.poses });
    cheer.dispose(); set.dispose();
    const stride = (sk.bones.length + 1) * 16;
    expect(vat.length).toBe(stride * own.rows);
    expect(vat.every(Number.isFinite)).toBe(true);
    const row = (d: Float32Array, start: number, k = 0): Float32Array => d.subarray((start + 1 + k) * stride, (start + 2 + k) * stride);
    const same = (a: Float32Array, b: Float32Array, eps = 1e-6): boolean => a.every((v, j) => Math.abs(v - b[j]) <= eps);
    const dist = (a: Float32Array, b: Float32Array): number => Array.from(a).reduce((m, v, j) => Math.max(m, Math.abs(v - b[j])), 0);
    const hips = sk.bones.indexOf(findBone(sk, 'Hips')!);
    // the hips' height in the world: a VAT row is the bone's pose relative to its bind (invBind × boneWorld), so the world pose is bindWorld × that
    const bindWorld = sk.bones[hips].getAbsoluteInverseBindMatrix().clone().invert();
    const hipY = (d: Float32Array, start: number, k: number): number => bindWorld.multiply(Matrix.FromArray(row(d, start, k), hips * 16)).m[13];
    const armBones = ['LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm'].map((n) => sk.bones.indexOf(findBone(sk, n)!));
    const armMove = (start: number, frames: number, ref: Float32Array): number => {
      let m = 0;
      for (let k = 0; k < frames; k += 4) for (const bi of armBones) for (let j = 0; j < 16; j++) m = Math.max(m, Math.abs(row(vat, start, k)[bi * 16 + j] - ref[bi * 16 + j]));
      return m;
    };
    // each set slot (and the cheer) is a seamless 4 s loop: the wrap is no bigger a jump than any frame to the next; the pad row is its first pose
    for (const n of slots) {
      const r = own.ranges[n];
      expect(r.frames, n).toBe(120);
      let stepMax = 0;
      for (let k = 1; k < r.frames; k++) stepMax = Math.max(stepMax, dist(row(vat, r.start, k - 1), row(vat, r.start, k)));
      expect(stepMax, `${n} moves`).toBeGreaterThan(1e-4);
      expect(dist(row(vat, r.start, r.frames - 1), row(vat, r.start, 0)), `${n} wrap`).toBeLessThanOrEqual(stepMax * 1.5 + 1e-6);
      expect(same(vat.subarray(r.start * stride, (r.start + 1) * stride), row(vat, r.start, 0)), `${n} pad`).toBe(true);
    }
    // the arms come out of the shared clips' T-pose (the shared idle never keys an arm) in every set clip, standing and seated
    const tpose = row(plain, shared.ranges.stand_idle.start, 0);
    for (const n of ['stand_idle', 'stand_clap', 'sit_idle', 'sit_clap'] as const) expect(armMove(own.ranges[n].start, 120, tpose), `${n} arms`).toBeGreaterThan(0.2);
    // the set clips are not the shared ones
    for (const n of FRONT_SET_SLOTS) expect(dist(row(vat, own.ranges[n].start, 7), row(plain, shared.ranges[n].start, 7)), n).toBeGreaterThan(0.05);
    // the seat: the standing idle's hips height less the seated idle's is about this body's drop (within 4 cm: the hips' own bob and tilt differ between the clips)
    const mean = (f: (k: number) => number): number => { let s = 0; for (let k = 0; k < 120; k++) s += f(k); return s / 120; };
    const stand = mean((k) => hipY(vat, own.ranges.stand_idle.start, k)), seated = mean((k) => hipY(vat, own.ranges.sit_idle.start, k));
    expect(Math.abs(stand - seated - drop), `${key} measured drop ${(stand - seated).toFixed(4)} vs ${drop}`).toBeLessThan(0.04);
    // the shared seated clips are baked at this body's drop: every one sits exactly (SEAT_DROP - drop) higher than the single-0.42 bake (the hips' world height,
    // to a centimetre: the hips' own pose moves the matrix a little), and the standing ends of rise / sit_down are untouched
    const lift = SEAT_DROP - drop;
    for (const [n, k] of [['sit_cheer', 0], ['sit_groan', 0], ['rise', 0], ['sit_down', own.ranges.sit_down.frames - 1]] as const) {
      const now = hipY(vat, own.ranges[n].start, k), was = hipY(dropless, own.ranges[n].start, k);
      expect(Math.abs(now - was - lift), `${key} ${n}@${k} lifted by ${(now - was).toFixed(4)}, expected ${lift.toFixed(4)}`).toBeLessThan(0.01);
      expect(Math.abs(now - seated), `${n}@${k} stays within 9 cm of the v4 seated hips (${(now - seated).toFixed(4)})`).toBeLessThan(0.09);
    }
    expect(hipY(vat, own.ranges.rise.start, own.ranges.rise.frames - 1)).toBeCloseTo(hipY(dropless, own.ranges.rise.start, own.ranges.rise.frames - 1), 1);   // the mid key (now -drop + 0.2, SEATDROP-SPEC) moves the last sampled frame by up to a centimetre
    expect(hipY(vat, own.ranges.sit_down.start, 0)).toBeCloseTo(hipY(dropless, own.ranges.sit_down.start, 0), 2);
    expect(Math.abs(hipY(vat, own.ranges.rise.start, own.ranges.rise.frames - 1) - stand)).toBeLessThan(0.03);   // the shared standing pose is within 3 cm of the v4 standing idle's height
    expect(Math.abs(hipY(vat, own.ranges.sit_down.start, 0) - stand)).toBeLessThan(0.03);
    // the standing shared clips are bit-for-bit the shared bake's (the drop touches only the seated ones)
    for (const n of ['stand_groan'] as const) for (const k of [0, 9, shared.ranges[n].frames - 1]) expect(same(row(vat, own.ranges[n].start, k), row(plain, shared.ranges[n].start, k)), `${n}@${k}`).toBe(true);
    scene.dispose(); engine.dispose();
  }, 120000);

  it('without a seatDrop the seated clips bake exactly as before (the shared 0.42), and with one they move by the difference', async () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const url = CROWD_FRONT_URLS[2];   // sol, the largest difference (0.3766 vs 0.42)
    const c = await LoadAssetContainerAsync(data(join(PUBLIC, url)), scene, { pluginExtension: '.glb' });
    gateContainerRig(c, url);
    c.addAllToScene();
    const sk = c.skeletons[0];
    const mesh = c.meshes.find((m) => !!m.skeleton && m.getTotalVertices() > 0)!;
    const shared = layoutClips();
    const a = bakeBody(scene, sk, mesh, shared.ranges, shared.rows);
    const b = bakeBody(scene, sk, mesh, shared.ranges, shared.rows, { specs: CROWD_CLIPS, seatDrop: SEAT_DROP });
    const d = bakeBody(scene, sk, mesh, shared.ranges, shared.rows, { specs: CROWD_CLIPS, seatDrop: seatDropFor('sol') });
    expect(Buffer.from(a.buffer).equals(Buffer.from(b.buffer))).toBe(true);
    const stride = (sk.bones.length + 1) * 16;
    const hips = sk.bones.indexOf(findBone(sk, 'Hips')!);
    const y = (v: Float32Array, n: (typeof SEATED)[number]): number => v[(shared.ranges[n].start + 1) * stride + hips * 16 + 13];
    expect(y(a, 'sit_idle') - y(d, 'sit_idle')).toBeCloseTo(0.3766 - SEAT_DROP, 2);   // the hips' matrix is relative to its bind, so to the millimetre only
    const stand = (v: Float32Array): number => v[(shared.ranges.stand_idle.start + 1) * stride + hips * 16 + 13];
    expect(stand(a)).toBe(stand(d));
    scene.dispose(); engine.dispose();
  }, 60000);
});
