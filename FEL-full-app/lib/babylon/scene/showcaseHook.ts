// lane/rich-look: the showcase court's switch, and what the light rig knows of it (one handle on the scene): no import of the set itself
// (scene/showcaseCourt.ts), so the ink, the rig and the venue can ask without loading it.
import type { DefaultRenderingPipeline, DirectionalLight, HemisphericLight, Scene } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
import { readCourtLocation } from '../nexus/courtLocations';
import { urlLook, type QualityTier } from './QualityTier';
import { isLegacyLook } from './graphicsSetting';
import { sceneModeId } from './lookPolicy';

/** art.showcaseCourt: 1 = the showcase court (the default since the owner's yes of 2026-12-30), 0 = the court before it. 1v1 at Venice only. */
export const SHOWCASE_COURT = 1;
export const SHOWCASE_MODE = 'onevone';
export const showcaseKnob = (): number => urlLook('art.showcaseCourt') ?? feel('art.showcaseCourt', SHOWCASE_COURT);
/** Pure: the showcase stands only in 1v1, at Venice (no picked place), with the switch on, never under ?look=legacy. */
export function showcaseCourtOn(modeId: string | null | undefined, location: string | null | undefined, value: number = showcaseKnob(), legacy: boolean = isLegacyLook()): boolean {
  return value >= 0.5 && !legacy && modeId === SHOWCASE_MODE && (!location || location === 'venice');
}
/** The venue's question (core/NexusVenue.ts mountVenue). */
export const showcaseWanted = (scene: Scene, location: string | null | undefined): boolean => showcaseCourtOn(sceneModeId(scene), location);
/** No drawn outline in the pilot (visual/AnimeInk.ts asks at mount, before any place stands). */
export const showcaseNoInk = (modeId: string): boolean => { if (modeId !== SHOWCASE_MODE || showcaseKnob() < 0.5) return false; try { return showcaseCourtOn(modeId, readCourtLocation()); } catch { return false; } };

export interface ShowcaseLightCtx { tier: QualityTier; sun: DirectionalLight; hemi: HemisphericLight; pipeline: DefaultRenderingPipeline; rest: { exposure: number; vignette: number } }
export interface ShowcaseHandle { readonly ready: Promise<boolean>; readonly level: () => number; /** the probes' hand: one computer level, held */ hold(n: number): void; light(ctx: ShowcaseLightCtx): void; dispose(): void }
/** The scene's showcase, once mounted (scene.metadata.felShowcase); null on every other court. */
export const showcaseOf = (scene: Scene): ShowcaseHandle | null => (scene.metadata as { felShowcase?: ShowcaseHandle } | null)?.felShowcase ?? null;
