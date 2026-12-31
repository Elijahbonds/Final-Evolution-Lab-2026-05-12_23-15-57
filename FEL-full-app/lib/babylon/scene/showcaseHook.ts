// lane/rich-look: the showcase court's switch, and what the light rig knows of it (one handle on the scene): no import of the set itself
// (scene/showcaseCourt.ts), so the ink, the rig and the venue can ask without loading it.
import type { DefaultRenderingPipeline, DirectionalLight, HemisphericLight, Scene } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
import { readCourtLocation } from '../nexus/courtLocations';
import { urlLook, type QualityTier } from './QualityTier';
import { isLegacyLook } from './graphicsSetting';
import { isKeptMode, sceneModeId } from './lookPolicy';

/** art.showcaseCourt: 1 = the showcase court (the default since the owner's yes of 2026-12-30), 0 = the court before it. 1v1 at Venice only. */
export const SHOWCASE_COURT = 1;
export const SHOWCASE_MODE = 'onevone';
export const showcaseKnob = (): number => urlLook('art.showcaseCourt') ?? feel('art.showcaseCourt', SHOWCASE_COURT);
/** art.showcaseVenice (lane/rich-venice, 2026-12-31): 1 = the same court in the other open games played at Venice, 0 = theirs as before. It needs
 *  art.showcaseCourt as well: that one is the whole set's off switch. Ships 0 until the owner has seen the pictures (docs/RICH-LOOK.md). */
export const SHOWCASE_VENICE = 0;
export const SHOWCASE_VENICE_MODES: ReadonlySet<string> = new Set(['threevthree', 'threepoint']);
export const showcaseVeniceKnob = (): number => urlLook('art.showcaseVenice') ?? feel('art.showcaseVenice', SHOWCASE_VENICE);
/** Pure: which games may take it. A game that keeps its picture (karate, the physics arenas, the two dunk games) never does, whatever the switches say. */
export const showcaseMode = (modeId: string | null | undefined, venice: number = showcaseVeniceKnob()): boolean =>
  !!modeId && !isKeptMode(modeId) && (modeId === SHOWCASE_MODE || (venice >= 0.5 && SHOWCASE_VENICE_MODES.has(modeId)));
/** Pure: the showcase stands only in those games, at Venice (no picked place), with the switch on, never under ?look=legacy. */
export function showcaseCourtOn(modeId: string | null | undefined, location: string | null | undefined, value: number = showcaseKnob(), legacy: boolean = isLegacyLook(), venice: number = showcaseVeniceKnob()): boolean {
  return value >= 0.5 && !legacy && showcaseMode(modeId, venice) && (!location || location === 'venice');
}
/** The venue's question (core/NexusVenue.ts mountVenue). */
export const showcaseWanted = (scene: Scene, location: string | null | undefined): boolean => showcaseCourtOn(sceneModeId(scene), location);
/** No drawn outline in the pilot (visual/AnimeInk.ts asks at mount, before any place stands). */
export const showcaseNoInk = (modeId: string): boolean => { if (!showcaseMode(modeId) || showcaseKnob() < 0.5) return false; try { return showcaseCourtOn(modeId, readCourtLocation()); } catch { return false; } };

export interface ShowcaseLightCtx { tier: QualityTier; sun: DirectionalLight; hemi: HemisphericLight; pipeline: DefaultRenderingPipeline; rest: { exposure: number; vignette: number } }
export interface ShowcaseHandle { readonly ready: Promise<boolean>; readonly level: () => number; /** the probes' hand: one computer level, held */ hold(n: number): void; light(ctx: ShowcaseLightCtx): void; dispose(): void }
/** The scene's showcase, once mounted (scene.metadata.felShowcase); null on every other court. */
export const showcaseOf = (scene: Scene): ShowcaseHandle | null => (scene.metadata as { felShowcase?: ShowcaseHandle } | null)?.felShowcase ?? null;
