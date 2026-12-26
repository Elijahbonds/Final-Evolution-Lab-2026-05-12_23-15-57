// anatomicalSculptSwitch — Quality Phase 2 item #63 + #65 (lane/fel-quality-phase2-body-sculpt):
// High-detail in-house Blender anatomical body sculpt + 1024 normal/cavity/AO bake on net-new .sculpt.glb
// copies of builder bodies (male/female), coach body, and crowd/NPC bodies. One switch, off by default.
import { feel } from '@/lib/feel-panel/feel';

/** ui.anatomicalSculpt: 1 = builder, coach, and crowd bodies load their .sculpt.glb copies; 0 = today's bodies. */
export const ANATOMICAL_SCULPT = 0;

export function anatomicalSculptOn(): boolean {
  try { return feel('ui.anatomicalSculpt', ANATOMICAL_SCULPT) >= 0.5; } catch { return ANATOMICAL_SCULPT >= 0.5; }
}

const withSuffix = (url: string, suffix: string): string => url.replace(/\.glb$/, suffix);

let cachedSources: ReadonlySet<string> | null = null;
function sculptSources(): ReadonlySet<string> {
  if (!cachedSources) {
    cachedSources = new Set([
      // Builder male
      '/models/candidates/fel-kit-male.glb',
      '/models/candidates/fel-kit-male.mobile.glb',
      withSuffix('/models/candidates/fel-kit-male.glb', '.face.silhouette.fabric.glb'),
      // Builder female
      '/models/candidates/fel-kit-female.glb',
      '/models/candidates/fel-kit-female.mobile.glb',
      withSuffix('/models/candidates/fel-kit-female.glb', '.face.silhouette.fabric.glb'),
      // Coach
      '/models/coach/fel-elijah-coach.prep2.glb',
      withSuffix('/models/coach/fel-elijah-coach.prep2.glb', '.mobile.glb'),
      withSuffix('/models/coach/fel-elijah-coach.prep2.glb', '.fabric.glb'),
      withSuffix('/models/coach/fel-elijah-coach.prep2.glb', '.mobile.fabric.glb'),
      // Crowd / NPC (#65)
      '/models/crowd/scout.glb',
      '/models/crowd/marlow.glb',
      '/models/crowd/dodge.glb',
      '/models/crowd/pike.glb',
      '/models/crowd/bramble.glb',
    ]);
  }
  return cachedSources;
}

/** Explicit whitelist of body URLs that ship a verified .sculpt.glb copy (zero 404 risk for unlisted LOD/variant combos). */
export const SCULPT_AVAILABLE_SOURCES: ReadonlySet<string> = {
  get size() { return sculptSources().size; },
  has(value: string) { return sculptSources().has(value); },
  forEach(cb, thisArg) { sculptSources().forEach(cb, thisArg); },
  entries() { return sculptSources().entries(); },
  keys() { return sculptSources().keys(); },
  values() { return sculptSources().values(); },
  [Symbol.iterator]() { return sculptSources()[Symbol.iterator](); },
};

const SCULPT_SUFFIX = /\.sculpt\.glb$/;

/** The .sculpt.glb copy for a supported body URL, or null for any other file. */
export function anatomicalSculptCopyOf(url: string): string | null {
  return sculptSources().has(url) ? url.replace(/\.glb$/, '.sculpt.glb') : null;
}

/** The source file a .sculpt.glb copy stands for, or null when `url` is not a supported sculpt copy. */
export function sourceOfAnatomicalSculptCopy(url: string): string | null {
  if (!SCULPT_SUFFIX.test(url)) return null;
  const src = url.replace(SCULPT_SUFFIX, '.glb');
  return sculptSources().has(src) ? src : null;
}

/** URL to load while ui.anatomicalSculpt is on; returns `url` untouched when off (byte-identical default). */
export function anatomicalSculptLoadUrl(url: string, on: boolean = anatomicalSculptOn()): string {
  if (!on) return url;
  return anatomicalSculptCopyOf(url) ?? url;
}

/** Strip a supported .sculpt.glb suffix back to its source URL, else `url` itself. */
export function withoutAnatomicalSculpt(url: string): string {
  return sourceOfAnatomicalSculptCopy(url) ?? url;
}
