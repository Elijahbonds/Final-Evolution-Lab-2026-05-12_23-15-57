/**
 * lib/babylon/agents/sceneCensus.ts — what is in a scene, and what a mount left behind. Pure: it reads only `.name`
 * and observer counts, through a structural type, so it needs no Babylon import and can be tested with plain objects.
 *
 * WHY. The agent yard is a GUEST. It mounts into the Venice hub's own scene (lib/adventure/venice/protoScene.ts) —
 * it does not own it, does not create it, and must leave it exactly as it found it. The yard is also rebuilt from
 * scratch whenever the roster changes, which happens whenever a lane branch appears or goes quiet, so anything it
 * fails to clean up is not leaked once: it is leaked on a loop, in a tab the owner leaves open all day.
 *
 * MESH COUNTS WERE ALREADY CHECKED, AND THEY ARE NOT ENOUGH. An earlier probe confirmed the mesh count is unchanged
 * across nine rebuilds. That measured one of the six things a mount adds. `material.dispose()` in Babylon does NOT
 * dispose the material's textures unless asked, and the yard's 27 nameplates are DynamicTextures of about a
 * megabyte each — so the thing most likely to leak here is the thing the earlier measurement did not count.
 * Counting only what you already suspect is how this repository has been surprised before.
 *
 * MULTISETS, NOT SETS. Babylon happily holds several objects of one name, and the yard makes names from agent ids
 * through a lossy transform, so duplicates are expected rather than exotic. Diffing by set membership would hide a
 * leak of nine `yard_plate` textures behind the one that is still legitimately there. Everything here counts.
 */

/** Anything with a name: a mesh, a material, a texture, a node, a camera, a light. */
export interface Named {
  readonly name: string;
}

/** Just enough of a Babylon scene to take a census of it, so this file imports nothing. */
export interface SceneLike {
  readonly meshes: readonly Named[];
  readonly materials: readonly Named[];
  readonly textures: readonly Named[];
  readonly transformNodes: readonly Named[];
  readonly cameras: readonly Named[];
  readonly lights: readonly Named[];
  readonly onPointerObservable?: { readonly observers?: readonly unknown[] } | null;
  readonly onBeforeRenderObservable?: { readonly observers?: readonly unknown[] } | null;
}

/** The things a census counts. Named so a diff can report which kind leaked, not merely that something did. */
export const CENSUS_KINDS = ['meshes', 'materials', 'textures', 'transformNodes', 'cameras', 'lights'] as const;
export type CensusKind = (typeof CENSUS_KINDS)[number];

export interface SceneCensus {
  /** Per kind, how many of each name — a multiset, because duplicate names are ordinary here. */
  readonly counts: Readonly<Record<CensusKind, Readonly<Record<string, number>>>>;
  readonly pointerObservers: number;
  readonly beforeRenderObservers: number;
}

const tally = (items: readonly Named[]): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const i of items) out[i.name] = (out[i.name] ?? 0) + 1;
  return out;
};

/** Take the census. Reads nothing but names and observer counts, and changes nothing. */
export function censusOf(scene: SceneLike): SceneCensus {
  return {
    counts: {
      meshes: tally(scene.meshes),
      materials: tally(scene.materials),
      textures: tally(scene.textures),
      transformNodes: tally(scene.transformNodes),
      cameras: tally(scene.cameras),
      lights: tally(scene.lights),
    },
    pointerObservers: scene.onPointerObservable?.observers?.length ?? 0,
    beforeRenderObservers: scene.onBeforeRenderObservable?.observers?.length ?? 0,
  };
}

/** One kind's difference: `+2 yard_plate` means two more than before. */
export interface KindDiff {
  readonly kind: CensusKind;
  readonly name: string;
  readonly by: number;
}

export interface CensusDiff {
  /** Everything whose count changed, kind and name together. */
  readonly changed: readonly KindDiff[];
  readonly pointerObservers: number;
  readonly beforeRenderObservers: number;
}

/** What changed between two censuses. Positive means more now than before. */
export function censusDiff(before: SceneCensus, after: SceneCensus): CensusDiff {
  const changed: KindDiff[] = [];
  for (const kind of CENSUS_KINDS) {
    const was = before.counts[kind];
    const now = after.counts[kind];
    for (const name of new Set([...Object.keys(was), ...Object.keys(now)])) {
      const by = (now[name] ?? 0) - (was[name] ?? 0);
      if (by !== 0) changed.push({ kind, name, by });
    }
  }
  changed.sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));
  return {
    changed,
    pointerObservers: after.pointerObservers - before.pointerObservers,
    beforeRenderObservers: after.beforeRenderObservers - before.beforeRenderObservers,
  };
}

/**
 * Was the scene handed back as it was found? Only leftovers count: a mount that removed something it did not create
 * is a different and worse bug, but it is still not "clean", so anything at all that differs fails this.
 */
export function isClean(d: CensusDiff): boolean {
  return d.changed.length === 0 && d.pointerObservers === 0 && d.beforeRenderObservers === 0;
}

/** The difference in words, for a probe's output or a failing test. Empty when nothing differs. */
export function leakWords(d: CensusDiff): readonly string[] {
  const out = d.changed.map((c) => `${c.by > 0 ? '+' : ''}${c.by} ${c.kind}: ${c.name}`);
  if (d.pointerObservers !== 0) out.push(`${d.pointerObservers > 0 ? '+' : ''}${d.pointerObservers} pointer observers`);
  if (d.beforeRenderObservers !== 0) out.push(`${d.beforeRenderObservers > 0 ? '+' : ''}${d.beforeRenderObservers} before-render observers`);
  return out;
}
