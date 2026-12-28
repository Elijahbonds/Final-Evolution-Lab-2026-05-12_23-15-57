/** WHAT THE PAGE SHOWS OF THE MAGIC THAT CHANGES THE GROUND (lane/world-change): the four spells, which one is up, the energy, and the taps
 *  the page sends back. An external store, written only when something it shows has changed. */
export interface ChangeSpell { id: string; name: string; element: string }
export interface ChangeUiState { spells: readonly ChangeSpell[]; slot: number; /** energy in tenths */ energy10: number; /** when a cast was last refused because it may not stand there (ms) */ noteAt: number; /** what the note says */ note: string }
const SHUT: ChangeUiState = { spells: [], slot: 0, energy10: 10, noteAt: 0, note: '' };
class ChangeUi {
  private state = SHUT;
  private readonly fns = new Set<() => void>();
  private tap: number | 'slam' | null = null;
  getSnapshot = (): ChangeUiState => this.state;
  subscribe = (fn: () => void): (() => void) => { this.fns.add(fn); return () => { this.fns.delete(fn); }; };
  private put(s: ChangeUiState): void { this.state = s; this.fns.forEach((f) => f()); }
  open(spells: readonly ChangeSpell[]): void { this.tap = null; this.put({ ...SHUT, spells }); }
  close(): void { this.tap = null; if (this.state !== SHUT) this.put(SHUT); }
  set(slot: number, energy01: number): void { const e = Math.round(energy01 * 10); if (slot !== this.state.slot || e !== this.state.energy10) this.put({ ...this.state, slot, energy10: e }); }
  note(): void { this.say('Not here'); }
  say(note: string): void { this.put({ ...this.state, note, noteAt: Date.now() }); }
  press = (what: number | 'slam'): void => { this.tap = what; };
  take(): number | 'slam' | null { const t = this.tap; this.tap = null; return t; }
}
export const changeUi = new ChangeUi();
