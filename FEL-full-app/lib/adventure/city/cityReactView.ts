/**
 * QUALITY PASS 13 — the city's people react, on the people city-c8 already draws (`city.peopleReact`, ships 0: not mounted).
 *
 *   bodies    nothing new is drawn. The people are the shipped crowd's baked bodies (thin instances), so a reaction is made of what
 *             that crowd can do: one person's instance turned or shifted (CrowdHandle.poseSeat), and the crowd's own clap and cheer
 *             clips for one person (CrowdHandle.reactSeat).
 *   glance    a part turn toward you, then back.          wave    a full turn toward you, held, then back. THERE IS NO WAVE CLIP
 *   aside     a half-metre step away from you, facing you.         in the crowd's bake (clap, cheer, groan, rise, sit): the wave is
 *   greet     the wave's turn, and a line over them.               the turn alone until one is baked.
 *   cheer     the turn, and the crowd's clap (its cheer for someone who knows you well).
 *   line      one at a time, as a chip the page draws over the canvas (cityPeopleUi; the way city-c10 draws its name chips): no
 *             texture, no draw call.
 *   memory    a named person who reacts has met you today (cityMemory): written to this device only, and only with
 *             `city.peopleRemember` on.
 *   cost      a list walk ten times a second over the people drawn (a phone: six at most), and a matrix buffer set again when a
 *             pose moves (a few a second while someone turns). Nothing a frame when nobody is near.
 * Nothing here moves, slows or stops the player.
 */

import { Matrix, Vector3, type Scene } from '@babylonjs/core';
import { devOrAgentHooks } from '@/lib/agentRunHooks';
import type { ReactionKind } from '@/lib/babylon/visual/crowd/crowdReact';
import type { DayPart } from './cityLifePeople';
import {
  ASIDE_M, CityReactor, PlayerWatch, cityPeopleReactOn, cityPeopleRememberOn, cityPeopleUi, cityReactCfg, cityReputationStep, peopleOfSeats, sawOf,
  type CityReputationRead, type ReactCfg, type ReactEvent, type ReactKind, type SeatLike,
} from './cityReact';
import { dayOf, openCityMemory, type CityMemory, type MemoryStore } from './cityMemory';
import { cheerLine, greetingLine, hookedLine } from './cityReactLines';
import { arrivalFrom } from './cityReturn';
import { rideUi } from './cityVehicles';

/** What the view needs of city-c8's life view (cityLifeView.LifeView has all four). */
export interface ReactLife {
  seats(): SeatLike[];
  poseSeat(stand: string, i: number, pose: { yaw: number; dx?: number; dz?: number } | null): void;
  stirSeat(stand: string, i: number, kind: ReactionKind, strength?: number): void;
  stats(): { part: DayPart };
}
export interface ReactPlayer { pos: { x: number; z: number }; vel?: { x: number; z: number }; facingYaw: number; grounded?: boolean }

export interface CityReactOpts {
  tier: string;
  life: ReactLife;
  player: ReactPlayer;
  inRoom?: () => boolean;
  /** Tests hand these in; the city reads the panel, the clock, the device and the address bar. */
  cfg?: ReactCfg;
  remember?: boolean;
  store?: MemoryStore | null;
  today?: () => Date;
  seed?: number;
  reputation?: CityReputationRead | null;
  riding?: () => boolean;
  /** The door you came back from a game at (null: none). */
  arrived?: string | null;
}

export interface CityReact {
  frame(dt: number): void;
  /** Something the view cannot see: a trick (pass 12's moves can report one), a hello from a button. */
  note(act: 'greeted' | 'trick' | 'sport' | 'helped', door?: string | null): void;
  stats(): { people: number; active: Array<{ key: string; kind: ReactKind }>; posed: number; line: string | null; remembers: boolean; cap: number };
  dispose(): void;
}

// assumption: each of these (unseen).
/** How often people are asked (s) and a pose is re-placed (s). */
export const ASK_EVERY_S = 0.1;
export const POSE_EVERY_S = 0.066;
/** A glance turns this share of the way to you, and nobody turns further than this (rad): standing, seated. */
export const GLANCE_SHARE = 0.55;
export const MAX_TURN_RAD = { standing: 2.4, seated: 0.6 } as const;
/** How fast a pose eases (1/s), and how small a change is not worth a buffer (rad, m). */
export const POSE_EASE = 6;
export const POSE_EPS = { yaw: 0.04, m: 0.02 } as const;
/** How high over a person's feet the line sits (m): standing, seated. */
export const LINE_UP_M = { standing: 2.1, seated: 1.55 } as const;

const wrap = (a: number): number => { let d = a % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** Pure: where a reacting person should be now: the yaw offset from how they were laid, and the shift (m). */
export function poseTarget(kind: ReactKind, posture: 'standing' | 'seated', home: { x: number; z: number; yaw: number }, player: { x: number; z: number }): { dyaw: number; dx: number; dz: number } {
  if (kind === 'none') return { dyaw: 0, dx: 0, dz: 0 };
  const full = wrap(Math.atan2(player.x - home.x, player.z - home.z) - home.yaw);
  const max = MAX_TURN_RAD[posture];
  const dyaw = clamp(kind === 'glance' ? full * GLANCE_SHARE : full, -max, max);
  if (kind !== 'aside' || posture !== 'standing') return { dyaw, dx: 0, dz: 0 };
  const ax = home.x - player.x, az = home.z - player.z, d = Math.hypot(ax, az);
  // away from you; standing on the very spot, a step to their own right
  return d > 1e-3 ? { dyaw, dx: (ax / d) * ASIDE_M, dz: (az / d) * ASIDE_M } : { dyaw, dx: Math.cos(home.yaw) * ASIDE_M, dz: -Math.sin(home.yaw) * ASIDE_M };
}

/** The crowd clip a reaction plays, if any (the crowd has no wave: a wave and a greeting are the turn alone). */
export function clipOf(kind: ReactKind, warm: boolean): { kind: ReactionKind; strength: number } | null {
  return kind === 'cheer' ? (warm ? { kind: 'cheer', strength: 0.5 } : { kind: 'make', strength: 0.5 }) : null;
}

const arrivedDoor = (): string | null => {
  try { const a = arrivalFrom(typeof window !== 'undefined' ? window.location.search : '', null); return a.kind === 'spot' ? a.spot : null; } catch { return null; }
};

/** Mounts the reactions, or returns null with `city.peopleReact` 0 (nothing built, no storage read). */
export function mountCityReact(scene: Scene | null, o: CityReactOpts): CityReact | null {
  if (!o.cfg && !cityPeopleReactOn()) return null;
  const phone = o.tier === 'mobile';
  const cfg = o.cfg ?? cityReactCfg(phone);
  const memory: CityMemory = openCityMemory(o.remember ?? cityPeopleRememberOn(), ...(o.store !== undefined ? [o.store] : []));
  const today = o.today ?? (() => new Date());
  const reactor = new CityReactor(o.seed ?? 13, cfg);
  const watch = new PlayerWatch();
  const riding = o.riding ?? (() => { try { return rideUi.getSnapshot().ride !== 'none'; } catch { return false; } });
  const rep = (door: string): number => (o.reputation !== undefined ? cityReputationStep(door || null, o.reputation) : cityReputationStep(door || null));
  const arrived = o.arrived !== undefined ? o.arrived : arrivedDoor();
  if (arrived) watch.note('sport', undefined, arrived);

  interface Posed { stand: string; seat: number; posture: 'standing' | 'seated'; home: { x: number; y: number; z: number; yaw: number }; dyaw: number; dx: number; dz: number; sent: { dyaw: number; dx: number; dz: number } }
  const posed = new Map<string, Posed>();
  let t = 0, askSec = ASK_EVERY_S, poseSec = 0, people = 0, disposed = false;
  let last = { x: o.player.pos.x, z: o.player.pos.z };
  let line: { key: string; who: string; text: string; until: number } | null = null;

  const letGo = (): void => {
    for (const p of posed.values()) o.life.poseSeat(p.stand, p.seat, null);
    posed.clear(); line = null; cityPeopleUi.set(null);
  };

  const begin = (e: ReactEvent, seats: readonly SeatLike[]): void => {
    const s = seats.find((q) => q.stand === e.stand && q.i === e.seat);
    if (s && !posed.has(e.key)) posed.set(e.key, { stand: e.stand, seat: e.seat, posture: e.posture, home: { x: s.pos[0], y: s.pos[1], z: s.pos[2], yaw: s.yaw }, dyaw: 0, dx: 0, dz: 0, sent: { dyaw: 0, dx: 0, dz: 0 } });
    const fam = memory.tierAtLoad(e.id ?? ''), step = rep(e.door);
    const clip = clipOf(e.kind, fam + step >= 4);
    if (clip) o.life.stirSeat(e.stand, e.seat, clip.kind, clip.strength);
    const now = today();
    if (cfg.lines && (e.kind === 'greet' || (e.kind === 'cheer' && !line))) {
      const seen = e.id ? memory.seenAtLoad(e.id) : null;
      const text = hookedLine({ kind: e.kind, door: e.door, roll: e.roll }) ?? (e.kind === 'cheer' ? cheerLine(e.roll) : greetingLine({ tier: fam, saw: seen?.saw ?? null, daysAgo: seen ? Math.max(0, dayOf(now) - seen.day) : null, rep: step, roll: e.roll }));   // quality pass 15: hookedLine (null unless connected)
      line = { key: e.key, who: e.name, text, until: e.until };
    }
    // a hello made by stopping in front of them is remembered as a hello
    if (e.id) memory.note(e.id, dayOf(now), sawOf(e.kind === 'greet' && e.act === 'stopped' ? 'greeted' : e.act, riding()));
  };

  const place = (): void => {
    if (!line) { cityPeopleUi.set(null); return; }
    const p = posed.get(line.key);
    let x: number | null = null, y: number | null = null;
    const cam = scene?.activeCamera;
    if (scene && cam && p) {
      try {
        const eng = scene.getEngine(), w = eng.getRenderWidth(), h = eng.getRenderHeight();
        const css = (eng.getRenderingCanvas()?.clientWidth ?? w) / Math.max(1, w);
        const q = Vector3.Project(new Vector3(p.home.x + p.dx, p.home.y + LINE_UP_M[p.posture], p.home.z + p.dz), Matrix.Identity(), scene.getTransformMatrix(), cam.viewport.toGlobal(w, h));
        if (q.z >= 0 && q.z <= 1 && q.x >= 0 && q.y >= 0 && q.x <= w && q.y <= h) { x = Math.round(q.x * css); y = Math.round(q.y * css); }
      } catch { x = null; y = null; }
    }
    cityPeopleUi.set({ key: line.key, who: line.who, text: line.text, x, y });
  };

  const seam = devOrAgentHooks() && typeof window !== 'undefined' ? { stats: () => api.stats(), note: (a: 'greeted' | 'trick' | 'sport' | 'helped', door?: string | null) => api.note(a, door), memory: () => memory } : null;

  const api: CityReact = {
    frame(dt) {
      if (disposed) return;
      t += dt;
      const pos = o.player.pos;
      if (o.inRoom?.()) { if (posed.size || line) letGo(); last = { x: pos.x, z: pos.z }; return; }
      const speed = o.player.vel ? Math.hypot(o.player.vel.x, o.player.vel.z) : dt > 0 ? Math.hypot(pos.x - last.x, pos.z - last.z) / dt : 0;
      last = { x: pos.x, z: pos.z };
      const act = watch.step(dt, speed, o.player.grounded ?? true);
      askSec += dt;
      if (askSec >= ASK_EVERY_S) {
        askSec = 0;
        const seats = o.life.seats(), part = o.life.stats().part;
        const list = peopleOfSeats(seats, part);
        people = list.length;
        // someone let go by the stream (their crowd is gone): nothing to put back
        for (const [k, p] of posed) if (!seats.some((s) => s.stand === p.stand && s.i === p.seat)) { posed.delete(k); if (line?.key === k) line = null; }
        const started = list.length ? reactor.step(t, { people: list, player: { x: pos.x, z: pos.z, yaw: o.player.facingYaw }, act: act.act, actDoor: act.door, fam: (id) => memory.tierAtLoad(id ?? ''), rep }) : [];
        for (const e of started) begin(e, seats);
      }
      if (line && t >= line.until) line = null;
      poseSec += dt;
      if (poseSec >= POSE_EVERY_S && (posed.size || line || cityPeopleUi.getSnapshot())) {
        const k = 1 - Math.exp(-POSE_EASE * Math.min(poseSec, 0.1));   // a long gap is not a snap
        poseSec = 0;
        const live = reactor.active(t);
        for (const [key, p] of posed) {
          const e = live.find((q) => q.key === key);
          const want = poseTarget(e ? e.kind : 'none', p.posture, p.home, pos);
          p.dyaw += (want.dyaw - p.dyaw) * k; p.dx += (want.dx - p.dx) * k; p.dz += (want.dz - p.dz) * k;
          const home = !e && Math.abs(p.dyaw) < POSE_EPS.yaw && Math.hypot(p.dx, p.dz) < POSE_EPS.m;
          if (home) { o.life.poseSeat(p.stand, p.seat, null); posed.delete(key); continue; }
          if (Math.abs(p.dyaw - p.sent.dyaw) < POSE_EPS.yaw && Math.hypot(p.dx - p.sent.dx, p.dz - p.sent.dz) < POSE_EPS.m) continue;
          p.sent = { dyaw: p.dyaw, dx: p.dx, dz: p.dz };
          o.life.poseSeat(p.stand, p.seat, { yaw: p.home.yaw + p.dyaw, dx: p.dx, dz: p.dz });
        }
        place();
      }
    },
    note(act, door = null) { watch.note(act, undefined, door); },
    stats: () => ({ people, active: reactor.active(t).map((e) => ({ key: e.key, kind: e.kind })), posed: posed.size, line: line ? `${line.who ? `${line.who}: ` : ''}${line.text}` : null, remembers: memory.on, cap: cfg.cap }),
    dispose() {
      if (disposed) return;
      letGo();
      disposed = true;
      if (seam && (window as unknown as { __CITY_PEOPLE__?: unknown }).__CITY_PEOPLE__ === seam) delete (window as unknown as { __CITY_PEOPLE__?: unknown }).__CITY_PEOPLE__;
    },
  };
  if (seam) (window as unknown as { __CITY_PEOPLE__?: unknown }).__CITY_PEOPLE__ = seam;
  return api;
}
