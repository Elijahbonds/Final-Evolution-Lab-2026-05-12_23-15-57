/**
 * CO-3 (HOOPS-CONTROLS-OPT 2026-10-20): THE PRESS→START PROBE. Dev-only in the hoops modes: it stamps the bus event of a
 * press and the first frame the action it asked for starts (its clip or its state), and reports the median and the p90 per
 * action and device, the same way InputBus.bodyStats reports body lag.
 *
 * What it measures is the GAME's share: bus delivery → the mode frame that starts the action. The frame count is the
 * number of mode updates in between (tick()), so it needs no refresh-rate guess. What it cannot see is the device's own
 * share (the pad's report rate, the touch screen's sampling, the compositor and the display after the frame is drawn).
 *
 * No bar lives here. The target for each row is set after the first real measurement (a PM call; Elijah can overrule).
 */
import type { FelInput } from './InputBus';
import { STICK } from './StickHandle';

/** Which hand delivered the press. `link` is any other DOM event in flight (a message from a paired phone, say). */
export type PressDevice = 'pad' | 'keyboard' | 'touch' | 'link';
/** The wire a press arrives on. A start consumes the newest unconsumed press on its own wire. */
export type PressChannel = 'shoot' | 'rflick' | 'rstick' | 'pass' | 'post' | 'block';

export interface PressSample { action: string; device: PressDevice; ms: number; frames: number }
export interface PressRow { n: number; medMs: number; p90Ms: number; medFrames: number; p90Frames: number }

/**
 * The device behind a bus event. The keyboard and the touch deck emit inside their own DOM handler, so the event in
 * flight (`window.event`) names them; the pad poll runs in a rAF callback with no event in flight. The keyboard's sweep
 * keys step on timers (InputBus.sweepR), also with none — so "no event" is the pad only while a pad is adopted.
 * assumption: with a pad adopted, a keyboard sweep step counts as the pad's (the probe stamps rings, not keys).
 */
export function pressDevice(domEvent: unknown, gamepadActive: boolean, src?: string): PressDevice {
  if (src === 'key' || src === 'space') return 'keyboard';
  const type = domEvent && typeof (domEvent as { type?: unknown }).type === 'string' ? (domEvent as { type: string }).type : '';
  if (type.startsWith('key')) return 'keyboard';
  if (type.startsWith('pointer') || type.startsWith('touch') || type.startsWith('mouse')) return 'touch';
  if (type) return 'link';
  return gamepadActive ? 'pad' : 'keyboard';
}

/** True on the sample that carries a value up across `ring` (from under it to at or over it). */
export function crossedUp(prev: number, next: number, ring: number): boolean {
  return prev < ring && next >= ring;
}

/** The nearest-rank quantile bodyStats uses, on an ascending list. */
function rank(sorted: readonly number[], q: number): number {
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1))];
}

/** Per `${action} ${device}`: n, and the median and p90 in ms and in frames. Pure. */
export function pressStats(samples: readonly PressSample[]): Record<string, PressRow> {
  const groups = new Map<string, PressSample[]>();
  for (const s of samples) {
    const k = `${s.action} ${s.device}`;
    const g = groups.get(k);
    if (g) g.push(s); else groups.set(k, [s]);
  }
  const out: Record<string, PressRow> = {};
  groups.forEach((g, k) => {
    const ms = g.map((s) => s.ms).sort((a, b) => a - b);
    const fr = g.map((s) => s.frames).sort((a, b) => a - b);
    out[k] = { n: g.length, medMs: rank(ms, 0.5), p90Ms: rank(ms, 0.9), medFrames: rank(fr, 0.5), p90Frames: rank(fr, 0.9) };
  });
  return out;
}

/** The spec table's rows (markdown). A row under `minN` samples says so instead of a number. Pure. */
export function pressTable(stats: Record<string, PressRow>, minN: number): string {
  const lines = ['| Action | Device | n | Median frames | p90 frames | Median ms | p90 ms |', '|---|---|---|---|---|---|---|'];
  for (const k of Object.keys(stats).sort()) {
    const r = stats[k];
    const [action, device] = k.split(' ');
    if (r.n < minN) lines.push(`| ${action} | ${device} | ${r.n} | UNMEASURED (n < ${minN}) | | | |`);
    else lines.push(`| ${action} | ${device} | ${r.n} | ${r.medFrames} | ${r.p90Frames} | ${r.medMs.toFixed(1)} | ${r.p90Ms.toFixed(1)} |`);
  }
  return lines.join('\n');
}

/** Pairs each start with the newest press on its wire. tick() once per mode update; press() on the bus event; start() on
 *  the frame the action starts. A start with no press behind it (a probe seam, the AI) records nothing. */
export class PressLatencyProbe {
  private frame = 0;
  private pending = new Map<PressChannel, { atMs: number; frame: number; device: PressDevice }>();
  private list: PressSample[] = [];
  private rMag = 0; private lTrig = 0;
  tick(): void { this.frame++; }
  /** A bus event → the presses it makes. Square = shoot, bottom = pass, Triangle = block, L2 up past the slot's 0.4 or L1 =
   *  post; the R stick up across the flick ring (a flick, a hesi) or out of home (a slow push, a sweep). A body event is
   *  nobody's press (no camera or pose input is timed here). */
  feed(e: FelInput, device: PressDevice, atMs: number): void {
    if (e.src === 'body') return;
    if (e.t === 'stick' && e.side === 'R') {
      const m = Math.hypot(e.x, e.y), was = this.rMag; this.rMag = m;
      if (crossedUp(was, m, STICK.flick)) this.press('rflick', device, atMs);
      if (crossedUp(was, m, STICK.centre)) this.press('rstick', device, atMs);
    } else if (e.t === 'trigger' && e.side === 'L') {
      const was = this.lTrig; this.lTrig = e.value;
      if (was <= 0.4 && e.value > 0.4) this.press('post', device, atMs);   // PlayerSlot's brace edge (> 0.4)
    } else if (e.t === 'button' && e.pressed) {
      if (e.btn === 'X') this.press('shoot', device, atMs);
      else if (e.btn === 'A') this.press('pass', device, atMs);
      else if (e.btn === 'Y') this.press('block', device, atMs);
      else if (e.btn === 'L1') this.press('post', device, atMs);
    }
  }
  press(channel: PressChannel, device: PressDevice, atMs: number): void {
    this.pending.set(channel, { atMs, frame: this.frame, device });
  }
  start(channel: PressChannel, action: string, atMs: number): PressSample | null {
    const p = this.pending.get(channel);
    if (!p) return null;
    this.pending.delete(channel);
    const s: PressSample = { action, device: p.device, ms: Math.max(0, atMs - p.atMs), frames: this.frame - p.frame };
    this.list.push(s);
    return s;
  }
  samples(): PressSample[] { return this.list.slice(); }
  stats(): Record<string, PressRow> { return pressStats(this.list); }
  reset(): void { this.pending.clear(); this.list = []; this.rMag = 0; this.lTrig = 0; }
}
