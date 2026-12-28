// lib/group-sessions/wire.ts — GROUP-SESSIONS (2026-12-26): what travels between the coach and each athlete's phone.
//
// THE SHAPE IS A STAR. Every athlete's phone talks to the coach and to nobody else; the coach's page tells each phone
// what the group is doing. An athlete's phone is never sent another athlete's skeleton: the board it gets is names,
// counts and places.
//
// TWO KINDS OF MESSAGE, the 1-to-1 sessions' own two (lib/coach/live/wire.ts), so a group rides what those ride: the
// peer connection's two data channels, or, with no direct path, the same relay.
//
//   POSE (unreliable). Athlete → coach only. The 1-to-1 frame, byte for byte: POSE_BYTES (105) bytes, 19 landmarks,
//   16-bit x/y, 8-bit visibility, no depth, no picture. Reused, not re-made (encodePose / decodePose).
//
//   CONTROL (reliable, ordered). Small JSON with one-letter keys. Every message from the other side is UNTRUSTED:
//   parseCtl takes only the shapes below, with bounded numbers and short strings, and drops the rest. A count is sent as
//   the block's running total, never as "one more", so a lost or repeated message cannot change it.
//
// Pure: no DOM, no network.
import { decodePose, encodePose, POSE_BYTES, type WirePose } from '@/lib/coach/live/wire';
import { isShoutKey, type ShoutKey } from './reactions';
import { MAX_ATHLETES } from './template';

export { decodePose, encodePose, POSE_BYTES, type WirePose };

/** Pose frames a second from each athlete to the coach's grid, and from the one the coach has opened. (new) */
export const GRID_POSE_HZ = 10;
export const FOCUS_POSE_HZ = 20;
/** How often the coach sends the board to each phone, at most (it also goes on every change of segment). (new) */
export const BOARD_EVERY_MS = 1000;
/** How often a phone sends its running count, at most. (new) */
export const TALLY_MIN_GAP_MS = 250;
export const PING_EVERY_MS = 2000;

export const WIRE_VERSION = 1;
export const CTL_MAX_CHARS = 8000;
export const ID_MAX = 40;
export const NAME_MAX = 24;
const MAX_BLOCKS = 256;
const MAX_STATIONS = 32;
const MAX_COUNT = 600;
const MAX_FAULTS = 5;
const MAX_MS = 24 * 60 * 60 * 1000;

/** One seat on the roster: [athleteId, name, slot, here]. The NAME comes from the coach's page (the account's own name,
 *  read by the server at the door), never from the athlete's phone. */
export type WireSeat = [id: string, name: string, slot: number, here: 0 | 1];
/** One row of the board: [seat index in the roster, reps, clean, points or -1 for "no points yet"]. */
export type WireRow = [seat: number, reps: number, clean: number, points: number];

export type Ctl =
  /** First message each way. `focus` (coach → athlete): send pose at the focus rate. */
  | { t: 'hi'; v: number; role: 'coach' | 'athlete' }
  | { t: 'pi'; a: number }
  | { t: 'po'; a: number; b: number }
  /** Coach → athlete: the clock (lib/group-sessions/clock.ts ClockState). */
  | { t: 'ck'; e: number; r: 0 | 1; el: number; at: number }
  /** Athlete → coach: "this is the time I have, and the slot I was given" (ClockEcho), sent when a coach says hi. s = -1: no slot yet. */
  | { t: 'ce'; e: number; r: 0 | 1; el: number; s: number }
  /** Coach → athlete: who is in the session, and which seat is yours. */
  | { t: 'ro'; you: number; s: WireSeat[] }
  /** Athlete → coach: my running count for a block, and the last rep's faults (the Mirror's own fault ids). */
  | { t: 'ty'; b: number; n: number; c: number; u: number; f: string[] }
  /** Coach → athlete: a block's board. m = scoring mode (0 raw, 1 graded, 2 percent of best). */
  | { t: 'bd'; b: number; m: 0 | 1 | 2; rows: WireRow[] }
  /** A shout-out from the fixed list. Athlete → coach: for the group. Coach → athlete: `from` is a seat index or -1 for
   *  the coach; `to` is a seat index or -1 for everyone. */
  | { t: 'rx'; k: ShoutKey; from?: number; to?: number }
  /** Coach → athlete: a preset cue, by its key (lib/coach/live/movements.ts cueText looks the words up). */
  | { t: 'cu'; n: number; k: string }
  /** Coach → athlete: how fast to send pose (the coach opened or closed your tile). */
  | { t: 'hz'; hz: number }
  /** The sender's OWN yes (1) or no (0) to video on this one link (owner, 2026-12-28). Coach → athlete: "I would like
   *  to see you" (or not). Athlete → coach: "you may" (or not). It says nothing about anybody else, and it is only one
   *  of the two yeses: lib/coach/live/videoConsent.ts decides, and the door's answer beats both. */
  | { t: 'vd'; a: 0 | 1 }
  /** Coach → athlete: the session is over, and what it leaves (lib/group-sessions/recap.ts, by seat index).
   *  st = standings rows; w = [block, seat] for each block winner; pb = [seat, station, clean, the best before or -1 for a
   *  first mark]; at = [seat, 0 full | 1 late | 2 left early | 3 part, visits, of]. */
  | { t: 'en'; m: 0 | 1 | 2; st: WireRow[]; w: [number, number][]; pb: [number, number, number, number, number][]; at: [number, number, number, number][]; sw: [number, number, number][] };

const int = (v: unknown, max: number, min = 0): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const num = (v: unknown, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max;
const bit = (v: unknown): v is 0 | 1 => v === 0 || v === 1;
const SAFE_ID = /^[A-Za-z0-9_-]{1,40}$/;
const FAULT_ID = /^[A-Za-z][A-Za-z0-9]{0,31}$/;

/** A display name made safe to draw: no control characters, no angle brackets, trimmed, at most NAME_MAX. */
export function cleanName(v: unknown): string {
  if (typeof v !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  return v.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, NAME_MAX);
}

export const encodeCtl = (m: Ctl): string => JSON.stringify(m);

/** The other side's control message, or null. Never throws. */
export function parseCtl(raw: unknown): Ctl | null {
  let v: unknown = raw;
  if (typeof raw === 'string') {
    if (raw.length > CTL_MAX_CHARS) return null;
    try { v = JSON.parse(raw); } catch { return null; }
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const m = v as Record<string, unknown>;
  switch (m.t) {
    case 'hi': return int(m.v, 1000) && (m.role === 'coach' || m.role === 'athlete') ? { t: 'hi', v: m.v, role: m.role } : null;
    case 'pi': return num(m.a, 1e13) ? { t: 'pi', a: m.a } : null;
    case 'po': return num(m.a, 1e13) && num(m.b, 1e13) ? { t: 'po', a: m.a, b: m.b } : null;
    case 'ck': return int(m.e, 1e6) && bit(m.r) && num(m.el, MAX_MS) && num(m.at, 1e13) ? { t: 'ck', e: m.e, r: m.r, el: m.el, at: m.at } : null;
    case 'ce': return int(m.e, 1e6) && bit(m.r) && num(m.el, MAX_MS) && int(m.s, MAX_ATHLETES - 1, -1) ? { t: 'ce', e: m.e, r: m.r, el: m.el, s: m.s } : null;
    case 'ro': {
      if (!int(m.you, MAX_ATHLETES - 1, -1) || !Array.isArray(m.s) || m.s.length > MAX_ATHLETES) return null;
      const s: WireSeat[] = [];
      for (const x of m.s) {
        if (!Array.isArray(x) || x.length !== 4 || typeof x[0] !== 'string' || !SAFE_ID.test(x[0]) || !int(x[2], MAX_ATHLETES - 1) || !bit(x[3])) return null;
        s.push([x[0], cleanName(x[1]), x[2], x[3]]);
      }
      return { t: 'ro', you: m.you, s };
    }
    case 'ty': {
      if (!int(m.b, MAX_BLOCKS - 1) || !int(m.n, MAX_COUNT) || !int(m.c, MAX_COUNT) || !int(m.u, MAX_COUNT) || !Array.isArray(m.f) || m.f.length > MAX_FAULTS) return null;
      if (m.c + m.u > m.n) return null;
      if (!m.f.every((f): f is string => typeof f === 'string' && FAULT_ID.test(f))) return null;
      return { t: 'ty', b: m.b, n: m.n, c: m.c, u: m.u, f: [...m.f] };
    }
    case 'bd': {
      if (!int(m.b, MAX_BLOCKS - 1) || !(m.m === 0 || m.m === 1 || m.m === 2) || !Array.isArray(m.rows) || m.rows.length > MAX_ATHLETES) return null;
      const rows: WireRow[] = [];
      for (const r of m.rows) {
        if (!Array.isArray(r) || r.length !== 4 || !int(r[0], MAX_ATHLETES - 1) || !int(r[1], MAX_COUNT * MAX_BLOCKS) || !int(r[2], MAX_COUNT * MAX_BLOCKS) || !int(r[3], 100_000, -1)) return null;
        rows.push([r[0], r[1], r[2], r[3]]);
      }
      return { t: 'bd', b: m.b, m: m.m, rows };
    }
    case 'rx': {
      if (!isShoutKey(m.k)) return null;
      const out: Ctl = { t: 'rx', k: m.k };
      if (m.from !== undefined) { if (!int(m.from, MAX_ATHLETES - 1, -1)) return null; out.from = m.from; }
      if (m.to !== undefined) { if (!int(m.to, MAX_ATHLETES - 1, -1)) return null; out.to = m.to; }
      return out;
    }
    case 'cu': return int(m.n, 1e6) && typeof m.k === 'string' && m.k.length <= 64 ? { t: 'cu', n: m.n, k: m.k } : null;
    case 'vd': return bit(m.a) ? { t: 'vd', a: m.a } : null;
    case 'hz': return m.hz === GRID_POSE_HZ || m.hz === FOCUS_POSE_HZ ? { t: 'hz', hz: m.hz } : null;
    case 'en': {
      if (!(m.m === 0 || m.m === 1 || m.m === 2)) return null;
      const tuples = (x: unknown, len: number, max: number, ok: (r: number[]) => boolean): number[][] | null => {
        if (!Array.isArray(x) || x.length > max) return null;
        const out: number[][] = [];
        for (const r of x) {
          if (!Array.isArray(r) || r.length !== len || !r.every((n) => int(n, 100_000, -1)) || !ok(r as number[])) return null;
          out.push([...(r as number[])]);
        }
        return out;
      };
      const seat = (n: number) => n >= 0 && n < MAX_ATHLETES;
      const st = tuples(m.st, 4, MAX_ATHLETES, (r) => seat(r[0]) && r[1] >= 0 && r[2] >= 0);
      const w = tuples(m.w, 2, MAX_BLOCKS * 2, (r) => r[0] >= 0 && r[0] < MAX_BLOCKS && seat(r[1]));
      const pb = tuples(m.pb, 5, MAX_ATHLETES * MAX_STATIONS * 2, (r) => seat(r[0]) && r[1] >= 0 && r[1] < MAX_STATIONS && r[2] >= 0 && r[4] >= 0 && r[4] <= 2);
      const at = tuples(m.at, 4, MAX_ATHLETES, (r) => seat(r[0]) && r[1] >= 0 && r[1] <= 3 && r[2] >= 0 && r[3] >= 0);
      const sw = tuples(m.sw, 3, MAX_STATIONS * MAX_ATHLETES, (r) => r[0] >= 0 && r[0] < MAX_STATIONS && seat(r[1]) && r[2] >= 0);
      if (!st || !w || !pb || !at || !sw) return null;
      return { t: 'en', m: m.m, st: st as WireRow[], w: w as [number, number][], pb: pb as [number, number, number, number, number][], at: at as [number, number, number, number][], sw: sw as [number, number, number][] };
    }
    default: return null;
  }
}

// ── what it costs ──────────────────────────────────────────────────────────────────────────────

/** Bytes a second of pose from `athletes` phones to the coach, payload only: everyone at the grid rate, one at the focus rate. */
export function poseBytesPerSec(athletes: number, focused: boolean): number {
  const frames = athletes * GRID_POSE_HZ + (focused && athletes > 0 ? FOCUS_POSE_HZ - GRID_POSE_HZ : 0);
  return frames * POSE_BYTES;
}

/** The same frames through the relay: base64 in JSON (4 characters for every 3 bytes), at `relayHz`, plus an envelope per frame. */
export function relayPoseCharsPerSec(athletes: number, relayHz: number, envelopeChars: number): number {
  return athletes * relayHz * (Math.ceil(POSE_BYTES / 3) * 4 + envelopeChars);
}
