// lodSpec — the LOD chain's levels, one table (lane/art-pipeline, art plan phase 2). Read by the build script
// (`scripts/art/lod-build.mts`), the guard (`scripts/art-lod-tests.ts`) and the runtime rule (`autoLod.ts`), so the three cannot drift.
// Pure: no imports, so a Node script loads it with nothing else.
export type LodLevel = 0 | 1 | 2 | 3;

/** One level of the chain: the triangle step and the map caps (ART-BRIEF-CONSOLE-GRADE §6). Every number is the art plan's
 *  `assumption:` (PLAN-ART-10PHASE row 8), checked on the rig, not on the owner's phone. */
export interface LodSpec {
  level: 1 | 2 | 3;
  /** meshoptimizer's target, a share of the source's triangles. */
  ratio: number;
  /** meshoptimizer's error bound, a share of the mesh's radius. */
  error: number;
  /** Keep open borders (hair-card edges, garment hems) where they are: no gap where a garment meets the body. */
  lockBorder: boolean;
  /** Largest map for a `skin*` material (the face and body share one map today). */
  skinCap: number;
  /** Largest map for every other material. */
  otherCap: number;
  /** Parts dropped at this level, by node or mesh name (case-insensitive). `body_under`: a finished body's skin under its clothes (lane/cast-one). */
  drop: readonly string[];
  /** The guard's ceiling: triangles of the file, as a share of the source's (the simplifier stops early on locked borders). */
  maxShare: number;
}

export const LOD_SPECS: readonly LodSpec[] = [
  { level: 1, ratio: 0.5, error: 0.01, lockBorder: true, skinCap: 1024, otherCap: 512, drop: ['body_under'], maxShare: 0.62 },
  { level: 2, ratio: 0.25, error: 0.05, lockBorder: false, skinCap: 512, otherCap: 512, drop: ['body_under', 'teeth', 'tongue', 'tearline', 'cornea', 'lash'], maxShare: 0.32 },
  { level: 3, ratio: 0.1, error: 0.1, lockBorder: false, skinCap: 256, otherCap: 256, drop: ['body_under', 'teeth', 'tongue', 'tearline', 'cornea', 'lash', 'eyes', 'eyebrow', 'brow'], maxShare: 0.14 },
];


/** `/models/rivals/ace.glb` → `/models/rivals/ace.lod2.glb`; level 0 is the file itself. */
export function lodUrl(url: string, level: LodLevel): string {
  return level === 0 ? url : url.replace(/\.glb$/i, `.lod${level}.glb`);
}
/** `/models/rivals/ace.lod2.glb` → `/models/rivals/ace.glb` (any other URL unchanged). */
export function lodSourceOf(url: string): string {
  return url.replace(/\.lod[1-3]\.glb$/i, '.glb');
}
