// sideBySide — two players, one screen, in 1v1 and 3v3 (lane/hoops-online, 2026-12-08).
//
// Owner (8 Dec, "beat the 3v3 streetball benchmark", item 1): the benchmark is online-only and its players' top complaint is that
// there is no couch play. Hoops had local multiplayer only as TURNS (the dunk duel's pass-the-pad, the 3-Point couch turns). This is
// HEAD TO HEAD at the same time on one screen: P1 plays the hero, P2 plays the rival (1v1: the rival himself; 3v3: the first body
// on the other team, his two team-mates the AI's). Two pads, or a pad and the keyboard. Phones: pads on a TV only (no touch split).
//
// THE JOIN. On the READY card every device is kept off the game's merged stream (InputBus.padFilter → none, InputBus.keysSlot →
// SBS_KEYS_SLOT), so nobody's press starts the game by accident. The first device to press A sits as P1, the next DIFFERENT device
// to press A sits as P2; P1 pressing A (or START) again tips off. Then the routing is set for the game: P1's device feeds the merged
// stream (the hero, exactly as a solo game reads it), P2's device stays on the slot stream and drives `p2Source`.
// A rematch keeps the seats (`rememberSeats`): the same two devices sit down again without pressing anything.
//
// FAIRNESS (the couch rule, lib/hoops/couchTurns.ts): a Side by Side game is never ranked, staked or paid — it posts nothing.
//
// Pure apart from the bus it is handed (an InputBus or a test fake): no DOM, no React, no Babylon.
import { LocalInputSource, type ControlSource, type Intent } from '@/lib/babylon/core/PlayerSlot';
import type { FelInput } from '@/lib/babylon/core/InputBus';
import { FEEL_BLOCK_PARAMS } from '@/lib/feel-panel/sessionGate';
import { feel } from '@/lib/feel-panel/feel';

/** The search param that asks for Side by Side on /play/onevone and /play/threevthree. (`couch` is the phone party room's.) */
export const SBS_PARAM = 'sbs';
/** lane/hoops-online knob `hoops.sideBySide`: 1 = the Side by Side start is offered and `?sbs=1` seats two; 0 = today (one player). */
export const SIDE_BY_SIDE_ON = 1;
export const sideBySideOn = (): boolean => feel('hoops.sideBySide', SIDE_BY_SIDE_ON) >= 0.5;
/** The slot the keyboard is sent to while Side by Side routes it (InputBus has pad slots 0–3). */
export const SBS_KEYS_SLOT = 7;
/** The two seats' colours: the bezel's P1 cyan and P2 pink (the dunk duel's). */
export const SBS_COLORS = ['#22d3ee', '#f43f5e'] as const;

export type SbsDevice = 'keys' | `pad${number}`;
export interface SbsSeat { device: SbsDevice; name: string }
export type SbsStep = 'join' | 'live';

/** The part of InputBus this needs (a test passes a fake). */
export interface SbsBus {
  padFilter: ((slot: number) => boolean) | null;
  keysSlot: number | null;
  onSlot(fn: (e: FelInput, slot: number) => void): () => void;
  emit(e: FelInput): void;
  pads(): readonly { slot: number; name: string }[];
}

/** Is Side by Side asked for on this page, and allowed? Never on a run that is ranked, staked, shared online or in a party. */
export function sideBySideRequested(search: string): boolean {
  let q: URLSearchParams;
  try { q = new URLSearchParams(search); } catch { return false; }
  if (q.get(SBS_PARAM) !== '1' || !sideBySideOn()) return false;
  for (const [key] of FEEL_BLOCK_PARAMS) if (key !== 'agent' && q.has(key)) return false;
  return !q.has('cup');   // a Last Form Standing match is one player's
}

export const deviceOf = (slot: number): SbsDevice => (slot === SBS_KEYS_SLOT ? 'keys' : `pad${slot}`);
export const slotOf = (d: SbsDevice): number => (d === 'keys' ? SBS_KEYS_SLOT : Number(d.slice(3)));

/** A device's name on its seat card: the pad's family ("XBOX PAD"), or KEYBOARD. */
export function deviceName(d: SbsDevice, pads: readonly { slot: number; name: string }[]): string {
  if (d === 'keys') return 'KEYBOARD';
  const p = pads.find((x) => x.slot === slotOf(d));
  const first = (p?.name || '').split(/[\s(]/)[0].toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 8);
  return !first || /^(WIRELESS|CONTROLL|GAMEPAD|GAME|USB|GENERIC|STANDARD)$/.test(first) ? 'GAME PAD' : `${first} PAD`;
}

/** The seats this page remembers for a rematch (module memory only: never stored, gone on a reload). */
let remembered: [SbsDevice, SbsDevice] | null = null;
export function rememberSeats(p1: SbsDevice | null, p2: SbsDevice | null): void { remembered = p1 && p2 ? [p1, p2] : null; }
export function rememberedSeats(): [SbsDevice, SbsDevice] | null { return remembered; }

/** A press that seats or tips off: A, or START. */
const isJoinPress = (e: FelInput): boolean => e.t === 'button' && e.pressed && (e.btn === 'A' || e.btn === 'START');

/**
 * One Side by Side game's seats and routing. `attach()` on the mode's load (the join card), `go()` when P1 tips off; `p2Source` is
 * the rival's ControlSource (neutral until P2 sits). `onChange` fires on every seat change (the mode puts it on the HUD).
 */
export class SideBySide {
  p1: SbsSeat | null = null;
  p2: SbsSeat | null = null;
  step: SbsStep = 'join';
  private unsub: (() => void) | null = null;
  private readonly p2Input = new LocalInputSource();
  /** The rival's controls: P2's device once seated, released (neutral) before. */
  readonly p2Source: ControlSource;
  onChange: (() => void) | null = null;

  constructor(private bus: SbsBus, private remember: [SbsDevice, SbsDevice] | null = rememberedSeats()) {
    const input = this.p2Input;
    this.p2Source = { poll: (): Intent => input.poll() };
  }

  /** The join card: every device off the merged stream, every press read here. A remembered pair sits down again at once. */
  attach(): void {
    this.detach();
    this.bus.padFilter = () => false;
    this.bus.keysSlot = SBS_KEYS_SLOT;
    this.unsub = this.bus.onSlot((e, slot) => this.see(e, slot));
    if (this.remember) {
      const live = new Set<SbsDevice>(['keys', ...this.bus.pads().map((p) => deviceOf(p.slot))]);
      const [a, b] = this.remember;
      if (live.has(a) && live.has(b) && a !== b) { this.p1 = this.seat(a); this.p2 = this.seat(b); this.onChange?.(); }
    }
  }

  /** Every slot-stream event: a join press on the card; P2's controls in the game. */
  see(e: FelInput, slot: number): void {
    const d = deviceOf(slot);
    if (this.step === 'live') {
      if (this.p2 && d === this.p2.device) this.p2Input.feed(e);
      return;
    }
    if (!isJoinPress(e)) return;
    if (!this.p1) { this.p1 = this.seat(d); this.onChange?.(); return; }
    if (d === this.p1.device) { this.go(); return; }
    if (!this.p2) { this.p2 = this.seat(d); this.onChange?.(); return; }
    if (d === this.p2.device && e.t === 'button' && e.btn === 'START') this.go();   // either seat may tip off with START
  }

  /** P2 stands up (back to one player against the AI). Only on the join card. */
  leaveP2(): void { if (this.step === 'join' && this.p2) { this.p2 = null; this.onChange?.(); } }

  /**
   * Tip off: P1's device feeds the merged stream (the hero), P2's stays on its slot (the rival). With nobody seated yet (a tap on
   * the card's START), everything feeds the hero as in a solo game. Wakes the harness with a START on the merged stream — unless the
   * game is already playing (`wake` false: the card's own START button woke it, and a second START would pause it).
   */
  go(wake = true): void {
    if (this.step === 'live') return;
    this.step = 'live';
    const p1 = this.p1?.device ?? null, p2 = this.p2?.device ?? null;
    this.bus.padFilter = p1 === null ? null : (slot) => deviceOf(slot) === p1 || (p2 === null && deviceOf(slot) !== 'keys');
    this.bus.keysSlot = p2 === 'keys' ? SBS_KEYS_SLOT : null;
    rememberSeats(p1, p2);
    this.onChange?.();
    if (!wake) return;
    this.bus.emit({ t: 'button', btn: 'START', pressed: true });
    this.bus.emit({ t: 'button', btn: 'START', pressed: false });
  }

  /** Two humans on the court. */
  get headToHead(): boolean { return this.step === 'live' && !!this.p2; }

  /** The HUD's seat cards: `sbsP1` / `sbsP2` (a device name, or '' for an empty seat) and the step. */
  hud(): Record<string, string> {
    return { sbs: this.step, sbsP1: this.p1?.name ?? '', sbsP2: this.p2?.name ?? '' };
  }

  detach(): void { this.unsub?.(); this.unsub = null; }

  /** The game is over (or the page unmounts): the bus back to how every other game reads it. */
  dispose(): void {
    this.detach();
    this.bus.padFilter = null;
    this.bus.keysSlot = null;
  }

  private seat(d: SbsDevice): SbsSeat { return { device: d, name: deviceName(d, this.bus.pads()) }; }
}

/** The end card's line: "P1 WINS" / "P2 WINS", from the hero's outcome (P1 is the hero). */
export function sideBySideHeadline(outcome: string | undefined): string {
  return outcome === 'WIN' ? 'P1 WINS' : outcome === 'LOSS' ? 'P2 WINS' : 'GAME OVER';
}
