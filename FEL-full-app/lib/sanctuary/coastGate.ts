/**
 * THE SANCTUARY'S GATE SIGN ON THE COAST (lane/sanctuary-finish, 2026-12-17; docs/SANCTUARY-PLAN.md §3.7 "from the Coast (a gate sign by
 * the Landing)"; sanctuary.coastDoorOn, with sanctuary.doorsOn). Where it stands and the little store the Coast's page reads: walk into
 * its ring and a card offers "Visit the Sanctuary" (lib/sanctuary/CoastGateCard.tsx), which opens /play/sanctuary?from=coast (its corner
 * link comes back to the Coast). The sign is a label over the page pinned to this spot (coastGateView.ts places it; no draws). The Coast's own spots (zoneLayout ZONE_SPOTS, zoneTown)
 * are not touched: the gate is the Sanctuary's, hooked into CoastZoneMode and the Coast's page by one call each.
 *
 * Pure: no Babylon, no DOM.
 */

/** On the sand beside the Landing's beach end, south of the jetty, clear of the boat, the street and the townsfolk (coastGate.test). */
export const COAST_GATE_AT: readonly [x: number, z: number] = [85, 19];
/** The Coast's `?spot=` for this sign: back from the Sanctuary you stand beside it, facing it. */
export const COAST_GATE_SPOT = 'sanctuary.gate';
export function coastGateSpawn(search: string, groundY: (x: number, z: number) => number): { pos: { x: number; y: number; z: number }; yaw: number } | null {
  try { if (new URLSearchParams(search).get('spot') !== COAST_GATE_SPOT) return null; } catch { return null; }
  const x = COAST_GATE_AT[0], z = COAST_GATE_AT[1] - COAST_GATE_R - 1.5;
  return { pos: { x, y: groundY(x, z), z }, yaw: 0 };
}
/** Walk this near the sign and its card shows (m). */
export const COAST_GATE_R = 3;
/** The sign's words: the garden's name as Play's chip shows it (a [PLACEHOLDER] the owner names). */
export const COAST_GATE_LABEL = 'The Sanctuary';
/** The sign draws NOTHING on the Coast's canvas: it is a label over the page, pinned to the gate's spot (coastGateView projects it each
 *  frame). Measured 2026-12-17: the Landing's pieces already sit at scripts/coast-zone-budget-tests.ts's PLACE_DRAWS 87 (pieces 6,2 and
 *  6,3 computed 87), so a drawn ring and sign (2 draws) made 89 — over the limit, which is not raised. Zero draws, zero textures. */
export const COAST_GATE_DRAWS = 0;
/** The label shows while you are this near the gate (m) and it is in front of the camera. */
export const COAST_GATE_SIGN_M = 45;
/** How high over the sand the label is pinned (m): a sign's height. */
export const COAST_GATE_SIGN_Y = 2.6;

export function nearCoastGate(x: number, z: number): boolean { return Math.hypot(x - COAST_GATE_AT[0], z - COAST_GATE_AT[1]) <= COAST_GATE_R; }

/** Whether you stand at the gate (the Coast's page reads it with useSyncExternalStore). */
/** Where the label stands on the page this frame (CSS px from the canvas's top left), or hidden. */
export interface GateSignPlace { show: boolean; x: number; y: number }
class CoastGateUi {
  private near = false;
  private readonly subs = new Set<() => void>();
  private readonly placers = new Set<(p: GateSignPlace) => void>();
  private last: GateSignPlace = { show: false, x: 0, y: 0 };
  /** The label's element moves itself by this (every frame, no React render): returns the unsubscribe. */
  onPlace = (f: (p: GateSignPlace) => void): (() => void) => { this.placers.add(f); f(this.last); return () => { this.placers.delete(f); }; };
  place(p: GateSignPlace): void {
    const l = this.last;
    if (p.show === l.show && (!p.show || (Math.abs(p.x - l.x) < 0.5 && Math.abs(p.y - l.y) < 0.5))) return;
    this.last = p; this.placers.forEach((f) => f(p));
  }
  getPlace = (): GateSignPlace => this.last;
  getSnapshot = (): boolean => this.near;
  subscribe = (f: () => void): (() => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  set(near: boolean): void { if (near === this.near) return; this.near = near; this.subs.forEach((f) => f()); }
}
export const coastGateUi = new CoastGateUi();
