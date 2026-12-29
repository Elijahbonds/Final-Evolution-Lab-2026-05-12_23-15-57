// lane/br-online: one MoveInput in ten bytes, and a packet of them. Every step's input goes twice (this packet and the next), so one
// lost packet loses nothing. The page that sends it plays the ROUNDED input too: both pages then step the same numbers.
import type { MoveInput } from '../../babylon/adventure/contracts';

export const INPUT_BYTES = 10;
const TAU = Math.PI * 2;
const BITS: readonly (keyof MoveInput)[] = [
  'jump', 'jumpHeld', 'dash', 'dashHeld', 'attackLight', 'attackHeavy', 'lock', 'guardHeld', 'magic', 'magicHeld', 'focusHeld', 'partner', 'fuse',
  'ascendHeld', 'descendHeld', 'interactHeld',
];
/** The presses that must land on exactly one step. */
export const EDGES: readonly (keyof MoveInput)[] = ['jump', 'dash', 'attackLight', 'attackHeavy', 'lock', 'magic', 'partner', 'fuse'];
const i8 = (v: number): number => Math.max(-100, Math.min(100, Math.round((Number.isFinite(v) ? v : 0) * 100))) & 255;
const f8 = (b: number): number => (b > 127 ? b - 256 : b) / 100;

export function packInput(i: MoveInput): Uint8Array {
  const b = new Uint8Array(INPUT_BYTES);
  let bits = 0;
  BITS.forEach((k, n) => { if (i[k]) bits |= 1 << n; });
  b[0] = bits & 255; b[1] = bits >> 8;
  b[2] = i8(i.move.x); b[3] = i8(i.move.y); b[4] = i8(i.look.x); b[5] = i8(i.look.y);
  const yaw = Math.round((((i.camYaw % TAU) + TAU) % TAU) / TAU * 65536) & 65535;
  b[6] = yaw & 255; b[7] = yaw >> 8;
  b[8] = i8(i.lean);
  b[9] = i.magicSlot === null ? 0 : (i.magicSlot & 7) + 1;
  return b;
}

/** Write a packed input into `out`. */
export function unpackInput(b: Uint8Array, out: MoveInput): MoveInput {
  const bits = b[0] | (b[1] << 8), o = out as unknown as Record<string, unknown>;
  BITS.forEach((k, n) => { o[k as string] = (bits & (1 << n)) !== 0; });
  out.move.x = f8(b[2]); out.move.y = f8(b[3]); out.look.x = f8(b[4]); out.look.y = f8(b[5]);
  let yaw = ((b[6] | (b[7] << 8)) / 65536) * TAU;
  if (yaw > Math.PI) yaw -= TAU;
  out.camYaw = yaw;
  out.lean = f8(b[8]);
  out.magicSlot = b[9] ? Math.min(3, b[9] - 1) : null;
  return out;
}

const same = (a: Uint8Array, b: Uint8Array): boolean => a.every((v, i) => v === b[i]);

/** Steps `first`, `first + 1`, … in one packet; a step the same as the one before it costs one byte. */
export function packSteps(first: number, steps: readonly Uint8Array[]): Uint8Array {
  const out: number[] = [first & 255, (first >> 8) & 255, (first >> 16) & 255, (first >>> 24) & 255, steps.length];
  steps.forEach((s, i) => { if (i > 0 && same(s, steps[i - 1])) out.push(1); else { out.push(0); for (const v of s) out.push(v); } });
  return Uint8Array.from(out);
}
/** At most this many steps in one packet (a page at 60 frames a second sends four; a slow frame sends all it stepped). */
export const MAX_PACKET_STEPS = 32;
export function readSteps(b: Uint8Array): { first: number; steps: Uint8Array[] } | null {
  if (b.length < 6) return null;
  const first = (b[0] | (b[1] << 8) | (b[2] << 16) | (b[3] << 24)) >>> 0, n = b[4], steps: Uint8Array[] = [];
  if (n < 1 || n > MAX_PACKET_STEPS) return null;
  let at = 5;
  for (let i = 0; i < n; i++) {
    const again = b[at++];
    if (again === 1 && i > 0) { steps.push(steps[i - 1]); continue; }
    if (again !== 0 || at + INPUT_BYTES > b.length) return null;
    steps.push(b.slice(at, at + INPUT_BYTES)); at += INPUT_BYTES;
  }
  return { first, steps };
}

export function toB64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s);
}
export function fromB64(s: unknown): Uint8Array | null {
  if (typeof s !== 'string' || s.length > 8192) return null;
  try { const r = atob(s); const b = new Uint8Array(r.length); for (let i = 0; i < r.length; i++) b[i] = r.charCodeAt(i); return b; } catch { return null; }
}

/** Steps the running page keeps in hand before it starts using a person's inputs: 50 ms of late packets cost nothing. [new number] */
export const CUSHION_STEPS = 3;
/** More than this many in hand is delay for nothing: two are used at once, their presses merged. [new number] */
export const MAX_STEPS_HELD = 10;

/** One person's inputs on the page that runs the match: used one a step, in order. */
export class InputSteps {
  private readonly held = new Map<number, Uint8Array>();
  private newest = 0;
  private filling = true;
  private last: MoveInput | null = null;
  /** The last step used (0: none yet). */
  used = 0;
  /** Steps played with nothing new in hand (the last held buttons go on). */
  starved = 0;

  get depth(): number { return this.held.size; }

  push(first: number, steps: readonly Uint8Array[]): void {
    steps.forEach((s, i) => {
      const n = first + i;
      if (n <= this.used) return;
      this.held.set(n, s);
      if (n > this.newest) this.newest = n;
    });
    if (this.held.size > 240) { for (const n of [...this.held.keys()].sort((a, b) => a - b).slice(0, this.held.size - 60)) { this.held.delete(n); this.used = Math.max(this.used, n); } }
  }

  private next(): Uint8Array | null {
    if (!this.held.size) return null;
    let n = this.used + 1;
    if (!this.held.has(n)) { n = Infinity; for (const k of this.held.keys()) if (k < n) n = k; }   // lost for good: go on from the oldest in hand
    const b = this.held.get(n)!;
    this.held.delete(n); this.used = n;
    return b;
  }

  /** This step's input into `out`. */
  take(out: MoveInput): void {
    if (this.filling && this.held.size >= CUSHION_STEPS) this.filling = false;
    const b = this.filling ? null : this.next();
    if (!b) {
      this.filling = true; this.starved++;
      if (this.last) copyHeld(this.last, out);
      return;
    }
    unpackInput(b, out);
    if (this.held.size > MAX_STEPS_HELD) {
      const o = out as unknown as Record<string, unknown>, pressed = EDGES.filter((k) => out[k]), slot = out.magicSlot;
      const c = this.next();
      if (c) { unpackInput(c, out); for (const k of pressed) o[k as string] = true; if (out.magicSlot === null) out.magicSlot = slot; }
    }
    this.last ??= { ...out, move: { ...out.move }, look: { ...out.look } };
    copyHeld(out, this.last);
  }
}

/** Everything held, none of the presses. */
function copyHeld(from: MoveInput, to: MoveInput): void {
  const mv = to.move, lk = to.look;
  Object.assign(to, from);
  to.move = mv; to.look = lk;
  mv.x = from.move.x; mv.y = from.move.y; lk.x = 0; lk.y = 0;
  const o = to as unknown as Record<string, unknown>;
  for (const k of EDGES) o[k as string] = false;
  to.magicSlot = null;
}
