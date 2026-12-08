/**
 * LANTERNSIDE: what the city page shows over the scene and what it asks of the scene (lane/city-shell, phase C1). Venice's
 * pattern (hubUi.ts): an external store React reads with useSyncExternalStore, written by the mode only when something changes.
 * The walk-up spot and the player's position are Venice's own stores (hubUi, hubPos), shared: one hub runs on a page.
 *
 *   district   the district the player stands in (the page's place line), written when it changes
 *   travel     a fast-travel ask from the page's map (a stop id), taken by the mode on its next frame
 *
 * Knobs (lib/feel-panel/knobs.ts, group "City · shell"):
 *   city.shellOn    1 = /play/city walks the city (new, the unlisted route only); 0 = a "coming soon" card back to Venice.
 *   city.streamOn   1 = the near rings stream by distance (new); 0 = every piece drawn near (the measuring control, not a way to play).
 */

import { feel } from '@/lib/feel-panel/feel';

/** city.shellOn (owner card 2026-12-08: `/play/city` unlisted until measured; shipped on for the unlisted route only). */
export const CITY_SHELL_ON = 1;
/** city.streamOn: 1 = stream the near rings by distance; 0 = every piece near (the control). */
export const CITY_STREAM_ON = 1;

export const cityShellOn = (): boolean => feel('city.shellOn', CITY_SHELL_ON) >= 0.5;
export const cityStreamOn = (): boolean => feel('city.streamOn', CITY_STREAM_ON) >= 0.5;

export interface CityUiState { district: string | null }

class CityUi {
  private state: CityUiState = { district: null };
  private travelAsk: string | null = null;
  private readonly listeners = new Set<() => void>();
  getSnapshot = (): CityUiState => this.state;
  subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  setDistrict(id: string | null): void {
    if (id === this.state.district) return;
    this.state = { district: id };
    this.listeners.forEach((fn) => fn());
  }
  /** The page's map: go to a stop. The mode takes it on its next frame. */
  travel(stop: string): void { this.travelAsk = stop; }
  takeTravel(): string | null { const t = this.travelAsk; this.travelAsk = null; return t; }
  reset(): void { this.travelAsk = null; this.setDistrict(null); }
}

export const cityUi = new CityUi();
