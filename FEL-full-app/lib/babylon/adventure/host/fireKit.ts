/**
 * THE SCRIPTED PLAYER (lane/open-fire, owner 2026-12-28: "Making sure we can fire everything in the open world").
 *
 * A test rig, like movement/testkit.ts: nothing in the game imports it. It plays the REAL thing headless:
 *   hands    the real InputBus, fed a fake pad, real key names, or what the touch overlay and the radial send;
 *   mapping  the real mapper (host/inputMap) and, in the story, the real scene routing (story/input);
 *   place    the real hosts: the test yard, the story (hub, Chapter 1's and Chapter 2's worlds, after them), the battle
 *            royale, and the walking places (Venice, the city, the coast) through their modes' own input filter;
 *   answers  the real movement, combat and magic views on a NullEngine scene, and the real StorySfx with a recorder.
 * Every case runs twice, with the press and without it, and only what the press ADDED counts as its answer.
 */

import { NullEngine, Scene, type TransformNode } from '@babylonjs/core';
import { InputBus, type FelInput } from '../../core/InputBus';
import { emptyAdventureSave, neutralInput, type ActorId, type AdventureActor, type AdventureBus, type AdventureEventName, type AdventureEvents, type MoveInput, type WallSegment } from '../contracts';
import { bindCombatView } from '../combat/view';
import type { CombatSystem, SuperEvent } from '../combat';
import { fightStateOf } from '../combat/fightState';
import { FightLook } from '../combat/fightLook';
import { castReadOf, fightBodyOn, targetOf } from '../combat/fightNotes';
import { chargingOf } from '../combat/strikeForms';
import { applyHit, makeHitSpec, resetHitSpec } from '../combat/damage';
import { createMonsterActor, MONSTERS } from '../combat/monsters/defs';
import { bindMagicView } from '../magic/view';
import type { MagicSystem } from '../magic';
import type { SpellLoadout } from '../magic/cast';
import type { MovementSystem } from '../movement';
import { bindMovementView } from '../movement/view';
import type { StorySfx } from '../audio/storySfx';
import { mountStorySfx } from '../audio/playStory';
import { createSandbox } from '../world/sandboxSetup';
import { StorySession } from '../story/session';
import { playthroughSave, playthroughSaveCh2 } from '../story/playthrough';
import { chapterDoneFlag, FLAG_FLIGHT_UNLOCKED, FLAG_FUSION_UNLOCKED } from '../story/flags';
import { routeStoryInput, settleStoryInput, storyInputState } from '../story/input';
import { partnerCanCarry } from '../contracts';
import { BRMatch, BR_PLAYER_ID } from '../br/match';
import { createInputMapper, lockKey, type InputMapper } from './inputMap';
import { sampleRail } from '../rails/railMath';
import { bindAdventureKeys } from './keys';
import { MoveNotes, partnerNotes, SUMMON_WORDS, type NoteSource } from './moveNotes';
import { RADIAL_SLICES, RadialGesture, slicePos } from './touchRadial';
import { FakePad, type PadControl } from '../../../input/fakePad';
import type { AdventureHost } from './AdventureHost';

export const DT = 1 / 60;

/** The effect sprites are painted on an OffscreenCanvas, which node has not got: a 2-D surface that draws nothing. */
(globalThis as unknown as { OffscreenCanvas: unknown }).OffscreenCanvas ??= class {
  constructor(readonly width: number, readonly height: number) {}
  getContext(): unknown {
    return new Proxy({} as Record<string, unknown>, { get: (o, k) => o[k as string] ?? ((..._a: unknown[]) => ({ addColorStop: () => {}, width: 1, data: new Uint8ClampedArray(4) })), set: (o, k, v) => { o[k as string] = v; return true; } });
  }
};

// ── the hands ─────────────────────────────────────────────────────────────────────────────────────────────────────

export type DeviceId = 'pad' | 'keyboard' | 'touch';
export const DEVICES: readonly DeviceId[] = ['pad', 'keyboard', 'touch'];

/** Everything a hand can hold down. */
export type Verb =
  | 'jump' | 'dash' | 'light' | 'heavy' | 'lock' | 'guard' | 'cast' | 'focus' | 'partner' | 'fuse' | 'slotPrev' | 'slotNext'
  | 'interact' | 'up' | 'right' | 'down' | 'left' | 'flick';

const PAD: Partial<Record<Verb, PadControl>> = {
  jump: 'A', dash: 'B', light: 'X', heavy: 'Y', guard: 'L1', lock: 'R1', focus: 'trigger.L', cast: 'trigger.R', interact: 'LS',
  partner: 'dpad.up', up: 'dpad.up', fuse: 'dpad.down', down: 'dpad.down', slotPrev: 'dpad.left', left: 'dpad.left', slotNext: 'dpad.right', right: 'dpad.right',
};
const KEY: Partial<Record<Verb, string>> = {
  jump: ' ', dash: 'Shift', light: 'l', heavy: 'i', lock: 'e', guard: 'q', cast: 'f', focus: 'r', interact: 'v',
  partner: '1', up: '1', fuse: '2', down: '2', slotPrev: '3', left: '3', slotNext: '4', right: '4', flick: 'o',
};
/** The overlay's own buttons (ui/modeVerbs `adventure`) and its d-pad; the rest is the radial. */
const TOUCH_BUTTON: Partial<Record<Verb, 'A' | 'B' | 'X' | 'Y'>> = { jump: 'A', dash: 'B', light: 'X', heavy: 'Y' };
const TOUCH_DPAD: Partial<Record<Verb, 'up' | 'down' | 'left' | 'right'>> = { slotPrev: 'left', slotNext: 'right', up: 'up', down: 'down', left: 'left', right: 'right' };

type KeyHandler = (ev: { key: string; type: string; repeat: boolean; preventDefault(): void }) => void;

/** One device in a player's hands, into one real InputBus. */
export class Hand {
  readonly bus = new InputBus();
  private keys = new Map<string, KeyHandler[]>();
  private raf: (() => void) | null = null;
  private readonly pad = new FakePad();
  private readonly gesture = new RadialGesture();
  private radial: Verb | null = null;
  private offKeys: () => void = () => {};
  private readonly wasd = { w: false, a: false, s: false, d: false };

  constructor(readonly id: DeviceId, private readonly ownKeys: boolean, onInput: (e: FelInput) => void) {
    const g = globalThis as Record<string, unknown>;
    const had = { window: g.window, raf: g.requestAnimationFrame, caf: g.cancelAnimationFrame };
    const info = console.info; console.info = () => {};
    g.window = { addEventListener: (t: string, f: KeyHandler) => { const l = this.keys.get(t) ?? []; l.push(f); this.keys.set(t, l); }, removeEventListener: () => {} };
    g.requestAnimationFrame = (f: () => void) => { this.raf = f; return 1; };
    g.cancelAnimationFrame = () => {};
    try {
      this.withPad(() => this.bus.start());
      this.bus.on(onInput);
      if (this.ownKeys) this.offKeys = bindAdventureKeys((e) => this.bus.emit(e), g.window as never, (ev) => lockKey({ onInput }, ev));
    } finally {
      console.info = info;
      if (had.window === undefined) delete g.window; else g.window = had.window;
      g.requestAnimationFrame = had.raf; g.cancelAnimationFrame = had.caf;
    }
  }

  private withPad(fn: () => void): void {
    const g = globalThis as Record<string, unknown>;
    const nav = Object.getOwnPropertyDescriptor(g, 'navigator'), raf = g.requestAnimationFrame;
    Object.defineProperty(g, 'navigator', { configurable: true, value: { getGamepads: () => (this.id === 'pad' ? [this.pad.state] : []) } });
    g.requestAnimationFrame = (f: () => void) => { this.raf = f; return 1; };
    try { fn(); } finally {
      if (nav) Object.defineProperty(g, 'navigator', nav); else delete g.navigator;
      g.requestAnimationFrame = raf;
    }
  }

  /** One browser frame: the bus polls its pads. */
  frame(): void { const f = this.raf; this.raf = null; if (f) this.withPad(f); }

  private key(key: string, down: boolean): void {
    for (const f of this.keys.get(down ? 'keydown' : 'keyup') ?? []) f({ key, type: down ? 'keydown' : 'keyup', repeat: false, preventDefault: () => {} });
  }
  /** The window lost focus (another tab): the bus lets go of everything it holds. */
  blur(): void { for (const f of this.keys.get('blur') ?? []) (f as unknown as () => void)(); }

  /** Is there anything on this device for `v`? */
  has(v: Verb): boolean {
    if (this.id === 'pad') return v === 'flick' || PAD[v] !== undefined;
    if (this.id === 'keyboard') { const k = KEY[v]; return k !== undefined && (this.ownKeys || !/^[1-4zxuo]$/.test(k)); }
    return v === 'flick' || !!TOUCH_BUTTON[v] || !!TOUCH_DPAD[v] || RADIAL_SLICES.some((s) => s.id === radialId(v));
  }

  /** The stick, in world directions (the camera looks along +z). */
  stick(x: number, z: number): void {
    if (this.id === 'pad') { this.pad.stick('L', x, -z); return; }
    if (this.id === 'touch') { this.bus.emit({ t: 'stick', side: 'L', x, y: -z }); return; }
    const want = { w: z > 0.35, s: z < -0.35, a: x < -0.35, d: x > 0.35 };
    for (const k of ['w', 'a', 's', 'd'] as const) if (want[k] !== this.wasd[k]) { this.wasd[k] = want[k]; this.key(k, want[k]); }
  }

  set(v: Verb, down: boolean): void {
    if (!this.has(v)) return;
    if (this.id === 'pad') {
      if (v === 'flick') { this.pad.stick('R', down ? 1 : 0, 0); return; }
      this.pad.press(PAD[v]!, down); return;
    }
    if (this.id === 'keyboard') { this.key(KEY[v]!, down); return; }
    if (v === 'flick') { this.bus.emit({ t: 'stick', side: 'R', x: down ? 1 : 0, y: 0 }); return; }
    const btn = TOUCH_BUTTON[v];
    if (btn) { this.bus.emit({ t: 'button', btn, pressed: down }); return; }
    const dir = TOUCH_DPAD[v];
    if (dir) { this.bus.emit({ t: 'dpad', dir, pressed: down }); return; }
    // the radial is ONE hub under one thumb: a second verb on it takes the thumb off the first
    if (down) {
      const p = slicePos(RADIAL_SLICES.findIndex((s) => s.id === radialId(v)));
      for (const e of this.gesture.move(p.x, p.y)) this.bus.emit(e);
      this.radial = v;
    } else if (this.radial === v) { for (const e of this.gesture.end()) this.bus.emit(e); this.radial = null; }
  }

  dispose(): void {
    const g = globalThis as Record<string, unknown>;
    const had = { window: g.window, caf: g.cancelAnimationFrame };
    g.window = { removeEventListener: () => {} }; g.cancelAnimationFrame = () => {};
    try { this.offKeys(); this.bus.stop(); } finally { if (had.window === undefined) delete g.window; else g.window = had.window; g.cancelAnimationFrame = had.caf; }
  }
}
const radialId = (v: Verb): string => (v === 'focus' ? 'slow' : v);

// ── the places ────────────────────────────────────────────────────────────────────────────────────────────────────

export type PlaceId = 'yard' | 'hub.new' | 'world1' | 'world1.bolt' | 'world2' | 'hub.after' | 'royale' | 'venice' | 'city' | 'coast';
export const PLACES: readonly PlaceId[] = ['yard', 'hub.new', 'world1', 'world1.bolt', 'world2', 'hub.after', 'royale', 'venice', 'city', 'coast'];
/** The places people walk in: their modes throw every fight press away on purpose (VeniceHubMode walkOnly, zoneMoveOnly). */
export const WALK_PLACES: ReadonlySet<PlaceId> = new Set(['venice', 'city', 'coast']);

export interface Place {
  id: PlaceId;
  playerId: ActorId;
  player(): AdventureActor;
  partner(): AdventureActor | null;
  actors: ReadonlyMap<ActorId, AdventureActor>;
  bus: AdventureBus;
  combat: CombatSystem;
  magic: MagicSystem;
  movement: MovementSystem;
  walls: readonly WallSegment[];
  mapper: InputMapper;
  loadout(): SpellLoadout;
  tSec(): number;
  onInput(e: FelInput): void;
  tick(): void;
  add(a: AdventureActor): void;
  command(): string;
  fusionOpen: boolean;
  /** Why a press did nothing, as the place's HUD reads it. */
  notes: Pick<NoteSource, 'magic' | 'partner' | 'combat'> & { summonNote?: () => string | null };
  /** May the partner that is here now carry a rider? */
  carries(): boolean;
  /** Through a gate to another place, the story's own warp (the story only). */
  warp?(worldId: string, spawnId: string): void;
  /** Set the bond with the partner (a run that has gone this far). */
  bond(n: number): void;
  dispose(): void;
}

/** The walking places' own filters, handed in by the test (their modes are heavy modules). */
export interface WalkFilters { venice(i: MoveInput): MoveInput; coast(i: MoveInput): MoveInput }
export const PASS: WalkFilters = { venice: (i) => i, coast: (i) => i };

function onHost(id: PlaceId, host: AdventureHost, o: { tick?: () => void; onInput?: (e: FelInput) => void; filter?: (i: MoveInput) => MoveInput; mapper?: InputMapper; before?: () => void; dispose?: () => void; fusionOpen?: boolean } = {}): Place {
  const mapper = o.mapper ?? createInputMapper();
  host.setInputSource(host.playerId, (out) => { mapper.fill(out, { camYaw: 0, state: host.player.state }); o.filter?.(out); });
  return {
    id, playerId: host.playerId, player: () => host.player, partner: () => host.partnerActor, actors: host.world.actors,
    bus: host.bus, combat: host.combat, magic: host.magic, movement: host.movement, walls: host.world.walls, mapper, loadout: () => host.loadout, tSec: () => host.tSec,
    onInput: o.onInput ?? ((e) => mapper.onInput(e)), tick: () => { o.before?.(); (o.tick ?? (() => host.tick()))(); }, add: (a) => { host.addActor(a); },
    command: () => host.partner?.command() ?? '', fusionOpen: o.fusionOpen ?? true, carries: () => { const d = host.partnerDefNow(); return !!d && partnerCanCarry(d).ride; }, bond: (n) => { const d = host.partner?.def(); if (d) d.bond = Math.max(d.bond, n); }, notes: { magic: host.magic, partner: partnerNotes(host), combat: host.combat }, dispose: o.dispose ?? (() => host.dispose()),
  };
}

function story(id: PlaceId): Place {
  const after = id === 'hub.after', w2 = id === 'world2';
  const save = after || w2 ? playthroughSaveCh2() : playthroughSave();
  const s = save.story;
  if ((after || w2) && save.partner) save.partner.bond = Math.max(save.partner.bond, 13);   // the first fusion (Chapter 1's end) raises the bond to 10 and adds 3
  if (id === 'hub.new') { s.chapterId = 'ch01'; s.beatId = 'b02-to-gate'; s.checkpoint = { worldId: 'hub', spawnId: 'hub.home' }; }
  if (id === 'world1') { s.chapterId = 'ch01'; s.beatId = 'b05-rail'; s.checkpoint = { worldId: 'w1', spawnId: 'w1.start' }; }
  if (id === 'world1.bolt') {
    s.chapterId = 'ch01'; s.beatId = 'b11-camp2'; s.checkpoint = { worldId: 'w1', spawnId: 'w1.start' };
    const bolt = `bolt.${save.partner?.element ?? 'light'}`; save.player.spells.known.push(bolt); save.player.spells.equipped[0] = bolt;
  }
  if (w2) { s.chapterId = 'ch02'; s.beatId = 'b06-hold'; s.checkpoint = { worldId: 'w2', spawnId: 'w2.court' }; }
  if (after) { s.flags[chapterDoneFlag('ch02')] = true; save.player.spells.known.push('mind.slowTime'); save.player.spells.equipped[1] = 'mind.slowTime'; }
  const session = new StorySession({ save, seed: 7 });
  session.start();
  const mapper = createInputMapper(), st = storyInputState();
  const host = session.host;
  const place = onHost(id, host, {
    mapper, filter: (i) => { session.trainer?.input(i); return i; }, fusionOpen: s.flags[FLAG_FUSION_UNLOCKED] === true && s.flags[FLAG_FLIGHT_UNLOCKED] === true,
    onInput: (e) => { routeStoryInput(e, session.runner, mapper, st); },
    before: () => settleStoryInput(session.runner, mapper, st),
    tick: () => session.tick(), dispose: () => session.dispose(),
  });
  place.warp = (w, at) => session.runtime.warpParty(w, at);
  return place;
}

function royale(): Place {
  const m = new BRMatch({ seed: 11, fighters: 4 });
  const mapper = createInputMapper();
  m.setInputSource(BR_PLAYER_ID, (out) => mapper.fill(out, { camYaw: 0, state: m.player?.state ?? 'ground' }));
  const f = m.fighterOf(BR_PLAYER_ID)!;
  let summons = 0;
  // the kit a good run ends with: every kind of scroll the match can drop is tried through `equip` (fireAll)
  const place: Place = {
    id: 'royale', playerId: BR_PLAYER_ID, player: () => m.world.actors.get(BR_PLAYER_ID)!,
    partner: () => (f.summonId ? m.world.actors.get(f.summonId) ?? null : null), actors: m.world.actors, bus: m.bus, combat: m.combat, magic: m.magic,
    movement: m.movement, walls: m.world.walls, mapper, loadout: () => f.kit.spells, tSec: () => m.tSec, onInput: (e) => mapper.onInput(e), tick: () => m.step(),
    add: (a) => { m.world.add(a); }, command: () => (f.summonId ? 'summoned' : ''), fusionOpen: true,
    carries: () => { const d = m.bond.summonDefOf(f.summonId ?? ''); return !!d && partnerCanCarry(d).ride; }, bond: (n) => { f.partner.bond = Math.max(f.partner.bond, n); }, dispose: () => m.dispose(),
    notes: {
      magic: m.magic, combat: m.combat, partner: { fuseRefusals: () => m.bond.refusedOf(BR_PLAYER_ID).fuses, lastFuseRefusal: () => m.bond.refusedOf(BR_PLAYER_ID).fuseWhy },
      summonNote: () => { const n = m.bond.refusedOf(BR_PLAYER_ID).summons, why = m.bond.lastSummonRefusal(BR_PLAYER_ID); if (n === summons) return null; summons = n; return why ? SUMMON_WORDS[why] : null; },
    },
  };
  // past the drop: everyone is down; the others are sent to the far corner so nobody walks into the case
  for (let i = 0; i < 60 * 40 && m.phase === 'drop'; i++) m.step();
  for (const x of m.fighters) if (x.id !== BR_PLAYER_ID) { m.bots.delete(x.id); const i = m.inputs.get(x.id); if (i) Object.assign(i, neutralInput()); }
  return place;
}

/** Where the cases stand in each place: open, flat ground with room round it. */
const STAND: Partial<Record<PlaceId, { x: number; z: number }>> = { yard: { x: 0, z: 40 }, 'hub.new': { x: 0, z: -14 }, 'hub.after': { x: 0, z: -14 }, world1: { x: 0, z: -590 }, 'world1.bolt': { x: 0, z: -590 } };

export function openPlace(id: PlaceId, walk: WalkFilters = PASS): Place {
  let p: Place;
  if (id === 'yard') { const sb = createSandbox({ seed: 7 }); p = onHost(id, sb.host, { dispose: () => { sb.runtime.dispose(); sb.host.dispose(); } }); }
  else if (id === 'royale') p = royale();
  else if (WALK_PLACES.has(id)) {
    // the walking places run the same host behind their own filter: the yard's ground stands in for the sand and the street
    const sb = createSandbox({ seed: 7, save: id === 'coast' ? null : { ...emptyAdventureSave(0), partner: null } });
    p = onHost(id, sb.host, { filter: id === 'coast' ? walk.coast : walk.venice, dispose: () => { sb.runtime.dispose(); sb.host.dispose(); } });
  } else p = story(id);
  const a = p.player(), at = STAND[id];
  if (at) { a.pos.x = at.x; a.pos.z = at.z; }
  // the place's own foes keep out of the way: a case brings its own
  for (const o of [...p.actors.values()]) if (o.kind === 'monster' || o.kind === 'boss' || (o.kind === 'bot' && o.id !== p.playerId)) { o.pos.x += 900; o.stats.hp.max = 1e6; o.stats.hp.cur = 1e6; }
  a.facingYaw = 0; a.vel.x = a.vel.y = a.vel.z = 0;
  p.movement.reset(a.id);
  const q = p.partner();
  if (q) { q.pos.x = a.pos.x + 1.4; q.pos.z = a.pos.z - 1; q.pos.y = a.pos.y; p.movement.reset(q.id); }
  return p;
}

// ── one run ───────────────────────────────────────────────────────────────────────────────────────────────────────

export interface Trace {
  events: { t: number; name: AdventureEventName; p: Record<string, unknown> }[];
  /** Strike ids the player swung, in order; and what else the body was seen doing. */
  moves: string[];
  seen: Set<string>;
  states: Set<string>;
  clips: Set<string>;
  effects: number;
  /** The most shapes (a bolt, a ring, a shell) shown at once over what stood there before. */
  shapes: number;
  sounds: Record<string, number>;
  supers: SuperEvent[];
  /** What the HUD told the player about a press that did nothing. */
  said: Set<string>;
  topSpeed: number;
  topVy: number;
  lowVy: number;
}

const EVENTS: readonly AdventureEventName[] = ['state', 'rail:enter', 'rail:switch', 'rail:trick', 'rail:exit', 'homing', 'mount', 'damage', 'ko', 'lock', 'spell:cast', 'fusion', 'time:scale', 'revive'];

export class Run {
  readonly trace: Trace = { events: [], moves: [], seen: new Set(), states: new Set(), clips: new Set(), effects: 0, shapes: 0, sounds: {}, supers: [], said: new Set(), topSpeed: 0, topVy: -99, lowVy: 99 };
  readonly hand: Hand;
  private readonly offs: (() => void)[] = [];
  private readonly sfx: StorySfx | null;
  private readonly notes: MoveNotes;
  private readonly views: { sync(): void; dispose(): void }[] = [];
  private lastMove: unknown = null;
  /** Ticks a body was held in the air by the player's mind. */
  held = 0;
  private dummies = 0;
  /** With `press` false every button is a rest: the control run. */
  constructor(readonly place: Place, device: DeviceId, readonly press: boolean, private readonly scene: Scene | null, ownKeys = place.id !== 'venice' && place.id !== 'city') {
    this.hand = new Hand(device, ownKeys, (e) => place.onInput(e));
    const tr = this.trace;
    for (const n of EVENTS) this.offs.push(place.bus.on(n, (p: AdventureEvents[typeof n]) => { tr.events.push({ t: place.tSec(), name: n, p: { ...(p as unknown as Record<string, unknown>) } }); }));
    this.sfx = mountStorySfx({ bus: place.bus, combat: place.combat, playerId: place.playerId, partnerId: () => place.partner()?.id ?? null, actor: (id) => place.actors.get(id), ambient: false, movement: place.movement, command: () => place.command() },
      (_n, o) => { tr.sounds[o.tag] = (tr.sounds[o.tag] ?? 0) + 1; });
    this.notes = new MoveNotes({ playerId: place.playerId, bus: place.bus, ...place.notes });
    this.offs.push(() => { this.sfx?.dispose(); this.notes.dispose(); });
    const mv = bindMovementView({
      animator: { play: (c: string) => { tr.clips.add(c); return null; }, setSpeed: () => {} } as never, poseNode: null as TransformNode | null,
      actor: () => place.actors.get(place.playerId), telemetry: () => place.movement.inspect(place.playerId), clock: () => place.tSec(),
    });
    this.views.push({ sync: () => mv.sync(DT), dispose: () => mv.dispose() });
    // the fight body (lane/fight-moves) picks its clips itself, on a real rig only: the same choice is asked here, without one
    const look = new FightLook();
    this.views.push({ sync: () => {
      const a = this.me, fs = fightStateOf(a), p = fightBodyOn() ? look.step(a, fs, castReadOf(a), fs.move ? targetOf(a)?.pos ?? null : null, Math.hypot(a.vel.x, a.vel.z), DT, chargingOf(a)) : null;
      if (p) tr.clips.add(p.clip);
    }, dispose: () => {} });
    if (scene) {
      const fx = countBursts(scene, () => { if (this.counting) tr.effects++; });
      this.offs.push(fx);
      const juice = { hitStop: () => {}, shake: () => {}, tint: (c: string | null) => { if (c) tr.effects++; } };
      this.views.push(bindCombatView({ scene, bus: place.bus, combat: place.combat, actors: place.actors, localPlayerId: place.playerId, juice } as never));
      this.views.push(bindMagicView({ scene, bus: place.bus, magic: place.magic, actors: place.actors, localPlayerId: place.playerId, juice } as never));
    }
  }

  get me(): AdventureActor { return this.place.player(); }
  tick(n = 1): void {
    for (let i = 0; i < n; i++) {
      this.hand.frame();
      this.place.tick();
      this.sample();
      this.sfx?.update(DT, 0);
      this.notes.say(this.place.notes.summonNote?.() ?? null);
      const said = this.notes.update(DT);
      if (said) this.trace.said.add(said);
      for (const v of this.views) v.sync();
    }
  }
  private shapeBase = 0;
  private shapesNow(): number { let n = 0; for (const m of this.scene?.meshes ?? []) if (m.isEnabled()) n++; return n; }
  /** The run is over: what a later run on the same scene does is not its own. */
  close(): void { this.counting = false; }
  private counting = true;
  private sample(): void {
    const a = this.me, tr = this.trace, fs = fightStateOf(a);
    if (this.scene) tr.shapes = Math.max(tr.shapes, this.shapesNow() - this.shapeBase);
    if (fs.move && fs.move !== this.lastMove) tr.moves.push(fs.move.id);
    else if (fs.move && fs.moveT <= DT * 1.01 && tr.moves.length && this.lastMove === fs.move) tr.moves.push(fs.move.id);
    this.lastMove = fs.move;
    if (fs.rollSec > 0) tr.seen.add('roll');
    if (fs.dashSec > 0) tr.seen.add('dash');
    if (fs.homingSec > 0) tr.seen.add('homingDash');
    if (fs.subArmedSec > 0) tr.seen.add('substitution');
    if (fs.guardWasHeld) tr.seen.add('guard');
    if (fs.barrierSec > 0) tr.seen.add('barrier');
    if (fs.foresightSec > 0) tr.seen.add('foresight');
    if (a.lock?.hard) tr.seen.add('lock');
    if (this.place.magic.holdingOf(a.id)) { tr.seen.add('hold'); this.held++; }
    if (this.place.magic.slowTimeActive(a.id)) tr.seen.add('slow');
    const t = this.place.movement.inspect(a.id);
    if (a.state === 'flight' && t) tr.seen.add(`flight.${t.flight.mode}`);
    tr.states.add(a.state);
    tr.topSpeed = Math.max(tr.topSpeed, Math.hypot(a.vel.x, a.vel.z));
    tr.topVy = Math.max(tr.topVy, a.vel.y); tr.lowVy = Math.min(tr.lowVy, a.vel.y);
    this.place.combat.drainSupers(tr.supers);
  }

  /** The set-up is over: forget what it did, so only the case itself is read. */
  mark(): void {
    const tr = this.trace;
    tr.events.length = 0; tr.moves.length = 0; tr.seen.clear(); tr.states.clear(); tr.clips.clear(); tr.effects = 0; tr.shapes = 0; this.shapeBase = this.shapesNow(); tr.sounds = {}; tr.supers.length = 0; tr.said.clear();
    tr.topSpeed = 0; tr.topVy = -99; tr.lowVy = 99; this.held = 0; this.lastMove = fightStateOf(this.me).move;
  }

  // ── the player's hands (a control run rests) ──
  stick(x: number, z: number): void { this.hand.stick(x, z); }
  /** Set-up input: pressed in both runs. */
  setup(v: Verb, down: boolean): void { this.hand.set(v, down); }
  setupTap(v: Verb, hold = 3, rest = 3): void { this.hand.set(v, true); this.tick(hold); this.hand.set(v, false); this.tick(rest); }
  hold(v: Verb): void { if (this.press) this.hand.set(v, true); }
  release(v: Verb): void { if (this.press) this.hand.set(v, false); }
  tap(v: Verb, hold = 3, rest = 3): void { this.hold(v); this.tick(hold); this.release(v); this.tick(rest); }

  // ── the set-up ──
  /** Drop the player onto the middle of the longest rail here, moving along it. False: this place has none. */
  onRail(): boolean {
    const paths = this.place.movement.railIndex()?.paths ?? [];
    if (!paths.length) return false;
    const path = paths.reduce((b, x) => (x.length > b.length ? x : b)), at = { x: 0, y: 0, z: 0 }, tan = { x: 0, y: 0, z: 0 }, a = this.me;
    sampleRail(path, path.length * 0.3, at, tan);
    a.pos.x = at.x; a.pos.y = at.y + 0.5; a.pos.z = at.z;
    this.throwOff(tan.x * 9, tan.z * 9);
    for (let i = 0; i < 30 && this.me.state !== 'grind'; i++) this.tick();
    return this.me.state === 'grind';
  }
  /** Set the player running at a slant into the first wall here. False: this place has none. */
  atWall(): boolean {
    const w = this.place.walls[0], a = this.me;
    if (!w) return false;
    const len = Math.hypot(w.b.x - w.a.x, w.b.z - w.a.z), tx = (w.b.x - w.a.x) / len, tz = (w.b.z - w.a.z) / len;
    a.pos.x = w.a.x + tx * len * 0.3 + w.nx * 0.7; a.pos.z = w.a.z + tz * len * 0.3 + w.nz * 0.7;
    a.vel.x = tx * 8 - w.nx * 3; a.vel.z = tz * 8 - w.nz * 3; a.facingYaw = Math.atan2(a.vel.x, a.vel.z);
    this.place.movement.reset(a.id);
    this.stick(tx - w.nx * 0.4, tz - w.nz * 0.4);
    return true;
  }
  private throwOff(vx: number, vz: number): void {
    const a = this.me;
    a.vel.x = vx; a.vel.y = 0; a.vel.z = vz; a.state = 'air'; a.grounded = false; a.facingYaw = Math.atan2(vx, vz);
    this.place.movement.reset(a.id);
  }
  partnerAway(): void { const q = this.place.partner(); if (q) { q.pos.x += 45; this.place.movement.reset(q.id); } }
  foe(o: { ahead?: number; side?: number; def?: keyof typeof MONSTERS; hp?: number } = {}): AdventureActor {
    const p = this.me;
    const d = MONSTERS[o.def ?? 'skitter'];
    const a = createMonsterActor(d, `dummy.${this.dummies++}`, { x: p.pos.x + (o.side ?? 0), y: p.pos.y, z: p.pos.z + (o.ahead ?? 1.6) });
    a.stats.hp.max = a.stats.hp.cur = o.hp ?? 5000; a.stats.poise.max = a.stats.poise.cur = 5000;
    a.facingYaw = Math.PI; a.team = -1;
    fightStateOf(a).weight = d.weight;
    this.place.add(a);
    return a;
  }
  /** Put a foe in front of the player, in reach (a runner has gone past it). */
  inFront(f: AdventureActor, d = 1.6): void { const a = this.me; f.pos.x = a.pos.x + Math.sin(a.facingYaw) * d; f.pos.z = a.pos.z + Math.cos(a.facingYaw) * d; }
  /** Every foe that already stands here steps back to this distance ahead. */
  foesBack(ahead: number): void { for (const a of this.place.actors.values()) if (a.id.startsWith('dummy.')) { a.pos.x = this.me.pos.x; a.pos.z = this.me.pos.z + ahead; } }
  /** A foe's strike landing on the player now. */
  strike(from: AdventureActor, damage = 8): void {
    const s = resetHitSpec(makeHitSpec());
    s.base = damage; s.source = 'strike'; s.via = 'dummy'; s.parryable = true; s.blockable = true; s.fromX = from.pos.x; s.fromZ = from.pos.z;
    applyHit(this.place.bus, this.place.tSec(), from, this.me, s);
  }
  has(name: AdventureEventName, pred: (p: Record<string, unknown>) => boolean = () => true): boolean { return this.trace.events.some((e) => e.name === name && pred(e.p)); }
  hits(): number { return this.trace.events.filter((e) => e.name === 'damage' && e.p.sourceId === this.place.playerId && e.p.outcome === 'hit').length; }

  dispose(): void { for (const v of this.views) v.dispose(); for (const f of this.offs) f(); this.hand.dispose(); this.place.dispose(); }
}

/** Count EffectsKit bursts in a scene: a pooled burst restarts its system, a one-off adds one; both call `start`. */
function countBursts(scene: Scene, onBurst: () => void): () => void {
  const seen = new Set<object>();
  const wrap = (ps: { start(d?: number): void }): void => {
    if (seen.has(ps)) return; seen.add(ps);
    const orig = ps.start.bind(ps); ps.start = (d?: number) => { onBurst(); orig(d); };
  };
  const list = scene.particleSystems as unknown as { start(d?: number): void }[] & { push(...a: unknown[]): number };
  for (const p of list) wrap(p);
  const push = list.push.bind(list);
  list.push = (...a: unknown[]) => { for (const p of a) wrap(p as never); return push(...(a as never[])); };
  return () => { (list as { push?: unknown }).push = Array.prototype.push; };
}

export function headlessScene(): Scene { return new Scene(new NullEngine()); }
