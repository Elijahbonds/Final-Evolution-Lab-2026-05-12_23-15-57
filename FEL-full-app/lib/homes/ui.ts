/**
 * HOMES: what the page shows of your home and what it asks (lane/homes-cities). Venice's pattern (hubUi, cityUi): a store React reads,
 * written by the mode only when something changed; the page's asks wait here for the mode's next frame.
 */
import type { PartKind, ThingKind, ThingUse } from './catalog';
import type { Brush, Place } from './tool';
import type { BuildDoc, Level } from './doc';
import type { Edit } from './edit';
import type { Trophy } from './trophies';
import type { ShotEnd } from './hoopShot';

export type HomeAsk =
  | { do: 'open'; place: Place } | { do: 'close' }
  | { do: 'hold'; k: ThingKind } | { do: 'brush'; b: Brush | null } | { do: 'press' } | { do: 'turn' } | { do: 'paint'; col: number } | { do: 'take' } | { do: 'lift' } | { do: 'drop' }
  | { do: 'use' } | { do: 'shoot' } | { do: 'undo' } | { do: 'redo' } | { do: 'edit'; e: Edit } | { do: 'template'; id: string } | { do: 'spare' } | { do: 'wall' }
  /** A party member's home stands on the plot instead of yours (null: yours again). Never saved, never built on. */
  | { do: 'visit'; doc: BuildDoc | null }
  /** Build on another floor of the house. */
  | { do: 'floor'; to: Level }
  /** The home kept on the account takes the place of this one, which goes into the spare slot (homes.account). */
  | { do: 'bring'; doc: BuildDoc }
  /** A finger on the picture: where (0..1 across and down) and how far it moved (as a share of the picture's height). */
  | { do: 'down'; x: number; y: number } | { do: 'drag'; dx: number; dy: number } | { do: 'up' } | { do: 'tap'; x: number; y: number } | { do: 'spin'; by: number } | { do: 'zoom'; by: number };

export interface HomeUiState {
  /** The home is ready to be shown (its kit has landed). */
  ready: boolean;
  building: Place | null;
  /** It is somebody else's home you see (homes.visits): look and use, no building. */
  visiting: boolean;
  /** The floor you build on, and how many the house has. */
  level: Level; floors: number;
  held: { k: ThingKind; col: number; fresh: boolean } | null;
  chosen: { id: string; k: ThingKind | PartKind; thing: boolean; col: number; m: number } | null;
  brush: Brush | null;
  /** Would a press do it, and if not, why. */
  ok: boolean; why: string | null;
  said: string | null;
  used: number; canUndo: boolean; canRedo: boolean; spare: boolean;
  /** False: this device would not keep the last change. */
  kept: boolean;
  name: string;
  trophies: readonly Trophy[];
  /** Where at home you are (null: neither inside nor in your yard): the page offers the build tool there. */
  at: Place | null;
  /** What the thing you stand at does (null: you stand at none). */
  useAt: ThingUse | null;
  /** The thing you stand at, when it answers on the spot (live.ts): its name and its button's words. */
  live: { name: string; label: string; /** you are on it: its card goes to the foot of the picture (seatCam.ts keeps you clear of it) */ seated: boolean } | null;
  /** The yard's shoot-around: makes and shots this visit, and how the last one went (null: none yet, or in the air). */
  shots: { made: number; taken: number; row: number; last: ShotEnd | null; flying: boolean };
}
const FIRST: HomeUiState = { ready: false, building: null, visiting: false, level: 0, floors: 1, held: null, chosen: null, brush: null, ok: true, why: null, said: null, used: 0, canUndo: false, canRedo: false, spare: false, kept: true, name: '', trophies: [], useAt: null, at: null, live: null, shots: { made: 0, taken: 0, row: 0, last: null, flying: false } };

class HomeUi {
  private state = FIRST;
  private asks: HomeAsk[] = [];
  private readonly listeners = new Set<() => void>();
  getSnapshot = (): HomeUiState => this.state;
  subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  private was = JSON.stringify(FIRST);
  /** Asked every frame: what it said last is kept, not worked out again. */
  set(s: HomeUiState): void { const now = JSON.stringify(s); if (now === this.was) return; this.was = now; this.state = s; this.listeners.forEach((fn) => fn()); }
  ask(a: HomeAsk): void { if (this.asks.length < 64) this.asks.push(a); }
  take(): HomeAsk[] { if (!this.asks.length) return this.asks; const a = this.asks; this.asks = []; return a; }
  /** The shoot-around's bar, 0..1, written each frame while you stand at your hoop (the card moves its mark without a render). */
  bar = 0;
  /** A record is playing (the page's soundtrack): the platter turns. */
  record = false;
  /** Finished training weeks from the player's own record (null: a guest, or not known): what a bigger home is earned by (unlocks.ts). */
  weeks: number | null = null;
  /** The player's mastery, handed in by the page (null: a guest, or not known yet). */
  mastery: ReadonlyArray<{ mode: string; name: string; tier: number }> | null = null;
  reset(): void { this.asks = []; this.set(FIRST); }
}
export const homeUi = new HomeUi();
