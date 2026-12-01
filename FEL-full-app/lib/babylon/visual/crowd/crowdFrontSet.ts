// crowdFrontSet — CROWD-FORGE-IDLE-1 v4 body set: the front-row forge rivals (halo, quill, sol, yara) stop T-posing in their idle, clap, seated idle
// and seated clap too (crowdFrontClips.ts did the cheer). 3D Art's per-body clip-only GLBs, one 4.0 s loop each (22 bones, absolute local TRS, 30 fps,
// 121 keys, the last equal to the first), authored on that rival's own bind: `<body>.crowd_<clip>-v4.glb`, shipped in public/models/crowd-forge-v4set/.
//
//   crowd_idle        -> the VAT slot stand_idle      crowd_seated       -> sit_idle
//   crowd_clap        -> stand_clap                   crowd_seated_clap  -> sit_clap
//
// Everything else a front fan does (sit_cheer, sit_groan, rise, stand_groan, sit_down) stays on the shared clips. Groan is NOT delivered (3D Art rejected
// every attempt) and NOTHING from the rejected-groan folder is wired. Those shared seated clips are baked with the body's own hips drop
// (crowdClips.seatDropFor), so rise / sit_down / sit_cheer meet the v4 seated clips at the same height.
//
// SOURCE OF TRUTH: /workspace/fel-specs/crowd-forge-idle-2026-11-10/ (NOTES.md "v4 body set", SHA1SUMS.txt, qc/qc-v4set.json). Behind the same flag as the
// cheer: crowdBake.bakeFront runs only under forgeFrontOn() (CROWD_FORGE_FRONT_ENABLED, off by default). Off, nothing here runs and no file is requested.
// A clip that fails to load leaves that one slot on the shared clip; the body still bakes.
//
// The pure parts (the manifest, the layout, the step lengths) have no Babylon import beyond the types; the loader needs a scene.

import { LoadAssetContainerAsync } from '@babylonjs/core';
import type { Scene, Skeleton, TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { boneNode } from '../../anim/boneLookup';
import { FRONT_CHEER_SECONDS } from './crowdFrontClips';
import { CROWD_CLIPS, layoutClips, type ClipRange, type CrowdClipName, type CrowdClipSpec } from './crowdVat';

export const FRONT_SET_DIR = '/models/crowd-forge-v4set';
/** One v4 set loop: 4.0 s (121 keys at 30 fps, the last equal to the first: 120 content rows), the cheer's length. */
export const FRONT_SET_SECONDS = FRONT_CHEER_SECONDS;

/** The clip names the set carries (the glTF animation's name, and the file name's middle). */
export const FRONT_SET_CLIPS = ['crowd_idle', 'crowd_clap', 'crowd_seated', 'crowd_seated_clap'] as const;
export type FrontSetClip = (typeof FRONT_SET_CLIPS)[number];
/** The VAT slot each set clip replaces on a front body. */
export const FRONT_SET_SLOT: Readonly<Record<FrontSetClip, CrowdClipName>> = {
  crowd_idle: 'stand_idle', crowd_clap: 'stand_clap', crowd_seated: 'sit_idle', crowd_seated_clap: 'sit_clap',
};
/** The slots a set can fill (the loop clips: each is played whole loops, idle or applause). */
export const FRONT_SET_SLOTS: readonly CrowdClipName[] = FRONT_SET_CLIPS.map((c) => FRONT_SET_SLOT[c]);

export interface FrontSetFile {
  key: string;
  clip: FrontSetClip;
  slot: CrowdClipName;
  /** The URL the app loads it from (public/ + this). */
  url: string;
  /** Size and sha1 pinned by the spec folder (NOTES.md "v4 body set", SHA1SUMS.txt: clips/<key>.<clip>-v4.glb). */
  bytes: number;
  sha1: string;
}
const file = (key: string, clip: FrontSetClip, bytes: number, sha1: string): FrontSetFile =>
  ({ key, clip, slot: FRONT_SET_SLOT[clip], url: `${FRONT_SET_DIR}/${key}.${clip}-v4.glb`, bytes, sha1 });

/** The sixteen clips, in clip then body order (halo, quill, sol, yara). */
export const FRONT_SET_FILES: readonly FrontSetFile[] = [
  { key: 'halo', clip: 'crowd_idle', bytes: 127504, sha1: '3bebb9dd800a2891f317c0eeb2a2e2c2a1ee78bf' },
  { key: 'quill', clip: 'crowd_idle', bytes: 127456, sha1: '3ac77f324c362be623c5881c5b1c1d01a84f4854' },
  { key: 'sol', clip: 'crowd_idle', bytes: 127376, sha1: 'eaf8de2f3ce1f3d7653c1aa90f0e6987a12c7953' },
  { key: 'yara', clip: 'crowd_idle', bytes: 127444, sha1: 'c9a2c5343888ce81457449ce5396c5814bccbcc8' },
  { key: 'halo', clip: 'crowd_clap', bytes: 127504, sha1: '9cf4e7211848f6cd90564ad54b9adfe5d26e55b5' },
  { key: 'quill', clip: 'crowd_clap', bytes: 127456, sha1: '2d5bf53721a234b884ce167ea0426083f4e0858e' },
  { key: 'sol', clip: 'crowd_clap', bytes: 127376, sha1: 'a29ded48596d94b1388103c29e359b56342536d1' },
  { key: 'yara', clip: 'crowd_clap', bytes: 127444, sha1: '7d14e784b889dee70dbcc5121b54af679a4f4c7b' },
  { key: 'halo', clip: 'crowd_seated', bytes: 127504, sha1: '3732b4fb3bdb476532e4956dd77f25c73f321647' },
  { key: 'quill', clip: 'crowd_seated', bytes: 127456, sha1: '136c7b39e551d5c9859189da8a60da37c87d3278' },
  { key: 'sol', clip: 'crowd_seated', bytes: 127376, sha1: '1582353c30058e2ec3f123e200e81c9722e3db94' },
  { key: 'yara', clip: 'crowd_seated', bytes: 127444, sha1: '4b6b7515ca10834a6818c88dc8649c11ca82f08c' },
  { key: 'halo', clip: 'crowd_seated_clap', bytes: 127512, sha1: '61bafef618e477e82f168c2ccbbf43ae8ce0f8d5' },
  { key: 'quill', clip: 'crowd_seated_clap', bytes: 127460, sha1: '6949ee3129c5aa43ced5355dfe93e95bfff80d4b' },
  { key: 'sol', clip: 'crowd_seated_clap', bytes: 127380, sha1: '50842c184fb09ee6578d001fe7499726f18ab4b4' },
  { key: 'yara', clip: 'crowd_seated_clap', bytes: 127448, sha1: '042e82f4992da6921e8b2bbb6f203a03c2f8b45b' },
].map((f) => file(f.key, f.clip as FrontSetClip, f.bytes, f.sha1));

/** One body's set files (empty for a body with none: it keeps the shared clips). */
export function frontSetFilesFor(key: string): readonly FrontSetFile[] {
  return FRONT_SET_FILES.filter((f) => f.key === key);
}

/** The shared clip list with each of `slots` as one 4 s loop (a slot not in FRONT_SET_SLOTS or stand_cheer is ignored). */
export function frontSetSpecs(slots: Iterable<CrowdClipName>): readonly CrowdClipSpec[] {
  const on = new Set<CrowdClipName>(slots);
  return CROWD_CLIPS.map((c) => (on.has(c.name) && (c.name === 'stand_cheer' || FRONT_SET_SLOTS.includes(c.name)) ? { ...c, seconds: FRONT_SET_SECONDS } : c));
}
const layouts = new Map<string, { ranges: Record<CrowdClipName, ClipRange>; rows: number }>();
/** The ranges of a front body baked with those slots as v4 loops (every later range moves). Same slots, same object. */
export function frontSetLayout(slots: Iterable<CrowdClipName>): { ranges: Record<CrowdClipName, ClipRange>; rows: number } {
  const specs = frontSetSpecs(slots);
  const k = specs.map((s) => s.seconds).join(',');
  let l = layouts.get(k);
  if (!l) { l = layoutClips(specs); layouts.set(k, l); }
  return l;
}

/** The set's loop clips a fan plays for a planned length: whole v4 loops (at least one) when this body carries that clip as a v4 loop, so a step
 *  ends where the loop does. Infinity (an idle held forever), a one-shot, and any clip the body has not got as a v4 loop: as planned. */
export function frontSetStepSeconds(clip: CrowdClipName, planned: number, ranges: Record<CrowdClipName, ClipRange> | undefined): number {
  if (!ranges || !Number.isFinite(planned) || !FRONT_SET_SLOTS.includes(clip) || clip === 'stand_idle' || clip === 'sit_idle') return planned;
  if (ranges[clip]?.seconds !== FRONT_SET_SECONDS) return planned;
  return Math.max(1, Math.round(planned / FRONT_SET_SECONDS)) * FRONT_SET_SECONDS;
}

/** A body's loaded set: a pose function per slot it filled. */
export interface FrontSet {
  /** Pose the live skeleton as that slot's v4 loop is at `t` seconds (wraps at 4 s). */
  poses: Partial<Record<CrowdClipName, (t: number) => void>>;
  /** The slots filled, in manifest order. */
  slots: CrowdClipName[];
  dispose(): void;
}

/** Load every set clip of one body and bind its tracks to `sk`'s bones by name. A clip that cannot be loaded is warned about (path only) and skipped. */
export async function loadFrontSet(scene: Scene, key: string, sk: Skeleton, urlOf: (f: FrontSetFile) => string = (f) => f.url, pluginExtension?: string): Promise<FrontSet> {
  const poses: FrontSet['poses'] = {}, slots: CrowdClipName[] = [], disposers: (() => void)[] = [];
  for (const f of frontSetFilesFor(key)) {
    try {
      // eslint-disable-next-line no-await-in-loop
      const container = await LoadAssetContainerAsync(urlOf(f), scene, pluginExtension ? { pluginExtension } : undefined);
      disposers.push(() => container.dispose());
      const group = container.animationGroups.find((g) => g.name === f.clip) ?? container.animationGroups[0];
      if (!group) throw new Error('no animation');
      const tracks: { node: TransformNode; ta: (typeof group.targetedAnimations)[number] }[] = [];
      for (const ta of group.targetedAnimations) {
        const name = (ta.target as { name?: string }).name;
        const node = name ? boneNode(sk, name) : null;
        if (node) tracks.push({ node, ta });
      }
      if (!tracks.length) throw new Error('no bone of the rig matches');
      poses[f.slot] = (t: number): void => {
        const loopT = t - Math.floor(t / FRONT_SET_SECONDS) * FRONT_SET_SECONDS;
        for (const { node, ta } of tracks) {
          const a = ta.animation;
          const v = a.evaluate(loopT * a.framePerSecond) as { clone?: () => unknown } | number;
          (node as unknown as Record<string, unknown>)[a.targetProperty] = typeof v === 'object' && v?.clone ? v.clone() : v;
        }
      };
      slots.push(f.slot);
    } catch (e) {
      console.warn('[FEL-CROWD] front set clip failed', f.url, (e as Error)?.message ?? e);
    }
  }
  return { poses, slots, dispose(): void { for (const d of disposers) d(); } };
}
