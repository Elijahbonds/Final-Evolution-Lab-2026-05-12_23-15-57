/**
 * EVERY MOVE, EVERY PLACE, EVERY DEVICE, EVERY STATE (lane/open-fire): the list the scripted player (host/fireKit.ts) works
 * through, and how each answer is read. A test rig: nothing in the game imports it.
 */

import type { Scene } from '@babylonjs/core';
import { SPELL_SLOTS } from '../contracts';
import { resetCombatSlice2ServerFlags, setCombatSlice2ServerFlags } from '../combat/barsTuning';
import { STARTER_SPELLS } from '../magic/spells';
import { strikeNoteOf } from '../combat/strikeForms';
import { STICK_STRIKES_V1 } from '../combat/strings';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { openPlace, Run, WALK_PLACES, type DeviceId, type PlaceId, type Verb, type WalkFilters, PASS } from './fireKit';

export type FireState = 'standing' | 'running' | 'air' | 'flying' | 'locked' | 'swarm' | 'low' | 'riding';
export const STATES: readonly FireState[] = ['standing', 'running', 'air', 'flying', 'locked', 'swarm', 'low', 'riding'];

export interface Move {
  id: string;
  group: 'strike' | 'defence' | 'move' | 'magic' | 'partner' | 'super';
  /** The buttons it needs (a device without one of them has no way to do it). */
  needs: Verb[];
  /** Before the press (both runs). */
  /** Get to where the move is made; false = this place has no such spot. */
  here?: (r: Run) => boolean;
  prep?: (r: Run) => void;
  play: (r: Run) => void;
  /** Did the game answer? */
  ok: (r: Run, control: Run) => boolean;
  /** The states it is meant for (absent = all). A state outside is "another button's meaning there", not a fault. */
  states?: FireState[];
  /** This is a quiet thing: no body, effect or sound of its own is expected (picking a slot). */
  quiet?: boolean;
  /** Played with the drive bar on (fel.combat.energy, 0 as shipped). */
  drive?: boolean;
  /** Played with combat.stickStrikesV1 on (as shipped). */
  stick?: boolean;
  /** Holds only while the story says so: the reason it is shut, or null when it is open. */
  shut?: (r: Run) => string | null;
}

const GROUND: FireState[] = ['standing', 'running', 'locked', 'swarm', 'low'];
const ON_FOOT: FireState[] = [...GROUND, 'air'];
const LOCKABLE: FireState[] = ['standing', 'running', 'air', 'flying', 'locked', 'swarm', 'low'];

const lockOn = (r: Run): void => { if (!r.me.lock?.hard) r.setupTap('lock'); };
const equip = (r: Run, id: string, slot = 0): boolean => {
  const lo = r.place.loadout();
  if (r.place.id.startsWith('world') || r.place.id.startsWith('hub')) {
    // the story: only what the story has taught, where the story put it
    const at = lo.equipped.indexOf(id);
    const has = lo.known.includes(id) && at >= 0;
    // not taught yet: the slot it would go in is empty, and that is the slot the player tries
    pick(r, has ? at : Math.max(0, lo.equipped.findIndex((s, i) => !s && i > 0)));
    return has;
  }
  // the yard and the royale: the book the place lends or drops, with this spell found and slotted
  (lo.known as string[]).includes(id) || (lo.known as string[]).push(id);
  (lo.equipped as (string | null)[])[slot] = id;
  pick(r, slot);
  return true;
};
const pick = (r: Run, slot: number): void => { for (let i = 0; i < SPELL_SLOTS && r.place.magic.selectedSlot(r.me.id) !== slot; i++) r.setupTap('slotNext', 2, 2); };
const cast = (id: string) => (r: Run): boolean => r.has('spell:cast', (p) => p.actorId === r.place.playerId && p.spellId === id);
const swung = (...ids: string[]) => (r: Run): boolean => ids.some((i) => r.trace.moves.includes(i));
const superOf = (tier: string) => (r: Run): boolean => r.trace.supers.some((s) => s.actorId === r.place.playerId && s.id.endsWith(`.${tier}`) && s.phase === 'start');

const viaDrive = (id: string) => (r: Run): boolean => r.has('damage', (p) => p.sourceId === r.place.playerId && p.via === `drive:${id}`);

const spellMoves: Move[] = STARTER_SPELLS.filter((s) => s.mind !== 'slowTime').map((s): Move => ({
  id: `spell ${s.id}`, group: 'magic', needs: ['cast'],
  prep: (r) => { if (s.requires?.fusionTier) { r.place.bond(s.requires.fusionTier >= 2 ? 40 : 10); r.tick(2); } equip(r, s.id); r.tick(2); },   // the bond first: it teaches its spell into a free slot (story.trainer), and the slot is picked after
  play: (r) => { r.hold('cast'); r.tick(50); r.release('cast'); r.tick(20); },
  ok: cast(s.id),
  shut: (r) => (!r.place.loadout().known.includes(s.id) ? 'the story has not taught it' : (s.requires?.fusionTier ?? 0) > r.me.fusion.tier ? 'the bond is not deep enough' : null),
}));

export const FIRE_MOVES: readonly Move[] = [
  // ── strikes ──
  { id: 'light', group: 'strike', needs: ['light'], play: (r) => { r.tap('light'); r.tick(30); }, ok: (r) => r.trace.moves.length > 0 },
  { id: 'light string', group: 'strike', needs: ['light'], play: (r) => { for (let i = 0; i < 4; i++) r.tap('light', 3, 15); r.tick(30); }, ok: (r) => r.trace.moves.length >= 3 },
  { id: 'heavy', group: 'strike', needs: ['heavy'], play: (r) => { r.tap('heavy'); r.tick(50); }, ok: (r) => r.trace.moves.length > 0 },
  { id: 'light light heavy', group: 'strike', needs: ['light', 'heavy'], play: (r) => { r.tap('light', 3, 15); r.tap('light', 3, 15); r.tap('heavy', 3, 15); r.tick(40); }, ok: (r) => r.trace.moves.length >= 3 },
  { id: 'rush (stick in + heavy)', group: 'strike', needs: ['heavy'], states: [...GROUND], play: (r) => { r.stick(0, 1); r.tap('heavy'); r.stick(0, 0); r.tick(40); }, ok: swung('rush') },
  { id: 'dash attack', group: 'strike', needs: ['dash', 'light'], states: ['standing', 'running', 'swarm', 'low'],   // locked, the dash is a dodge, and a press out of it is a strike of its own (combat.strikeFormsV1)
    play: (r) => { r.stick(0, 1); r.tap('dash', 2, 4); r.tap('light'); r.stick(0, 0); r.tick(40); }, ok: swung('rush') },
  { id: 'jump attack', group: 'strike', needs: ['jump', 'light'], states: ON_FOOT, play: (r) => { if (r.me.state === 'ground') r.tap('jump', 3, 8); r.tap('light'); r.tick(30); }, ok: swung('jumpKick') },
  { id: 'jump heavy', group: 'strike', needs: ['jump', 'heavy'], states: ON_FOOT, play: (r) => { if (r.me.state === 'ground') r.tap('jump', 3, 8); r.tap('heavy'); r.tick(30); }, ok: swung('jumpSpinKick') },
  { id: 'air string (after a launch)', group: 'strike', needs: ['light', 'heavy'], states: ['standing', 'locked', 'swarm', 'low'], play: (r) => { r.tap('light', 3, 15); r.tap('light', 3, 15); r.tap('heavy', 3, 28); r.tap('light', 3, 12); r.tap('light', 3, 12); r.tap('heavy', 3, 12); r.tick(20); }, ok: (r) => swung('airJab', 'airHook')(r) || swung('spike')(r) },
  { id: 'strike lands', group: 'strike', needs: ['light'], play: (r) => { r.tap('light'); r.tick(40); }, ok: (r) => r.hits() > 0 },
  // ── the strike forms (combat.strikeFormsV1, on): off the run, out of a dodge, and the held heavy ──
  { id: 'strike off the run', group: 'strike', needs: ['dash', 'light'], states: ['standing'], prep: (r) => { r.foesBack(12); }, play: (r) => { r.stick(0, -1); r.hold('dash'); r.tick(50); r.release('dash'); r.tap('light'); r.stick(0, 0); r.tick(30); }, ok: swung('kick') },
  { id: 'strike out of a roll', group: 'strike', needs: ['lock', 'dash', 'heavy'], states: ['standing', 'locked'], prep: lockOn, play: (r) => { r.stick(1, 0); r.tap('dash', 2, 4); r.stick(0, 0); r.tap('heavy', 3, 40); }, ok: swung('rush') },
  { id: 'charged heavy (hold)', group: 'strike', needs: ['heavy'], states: ['standing', 'locked'], play: (r) => { r.hold('heavy'); r.tick(60); r.release('heavy'); r.tick(30); }, ok: (r) => strikeNoteOf(r.me).charge > 0.3 },
  // ── the stick strikes (combat.stickStrikesV1, combat/strings.ts STICK_STRIKES): away turns or rises, sideways goes round ──
  { id: 'back kick (stick back + light)', group: 'strike', needs: ['light'], states: ['locked'], stick: true, play: (r) => { r.stick(0, -1); r.tick(1); r.tap('light'); r.stick(0, 0); r.tick(30); }, ok: swung('backSpin') },
  { id: 'round kick (stick sideways + light)', group: 'strike', needs: ['light'], states: ['locked'], stick: true, play: (r) => { r.stick(1, 0); r.tick(1); r.tap('light'); r.stick(0, 0); r.tick(30); }, ok: swung('roundhouse') },
  { id: 'spinning elbow (stick sideways + heavy)', group: 'strike', needs: ['heavy'], states: ['locked'], stick: true, play: (r) => { r.stick(1, 0); r.tick(1); r.tap('heavy'); r.stick(0, 0); r.tick(40); }, ok: swung('spinElbow') },
  { id: 'uppercut (light, stick back + light)', group: 'strike', needs: ['light'], states: ['locked'], stick: true, play: (r) => { r.tap('light', 3, 12); r.stick(0, -1); r.tick(1); r.tap('light'); r.stick(0, 0); r.tick(30); }, ok: swung('uppercutLink') },
  // ── defence ──
  { id: 'guard', group: 'defence', needs: ['guard'], states: ON_FOOT.concat('riding'), play: (r) => { r.hold('guard'); r.tick(30); r.release('guard'); r.tick(6); }, ok: (r) => r.trace.seen.has('guard') },
  { id: 'guard blocks a hit', group: 'defence', needs: ['guard'], states: ON_FOOT, play: (r) => { r.hold('guard'); r.tick(30); r.inFront(foeOf(r)); r.strike(foeOf(r)); r.tick(12); r.release('guard'); r.tick(6); }, ok: (r) => r.has('damage', (p) => p.targetId === r.place.playerId && p.outcome === 'blocked') },
  { id: 'parry', group: 'defence', needs: ['guard'], states: ON_FOOT, play: (r) => { r.hold('guard'); r.tick(3); r.strike(foeOf(r)); r.tick(12); r.release('guard'); r.tick(6); }, ok: (r) => r.has('damage', (p) => p.targetId === r.place.playerId && p.outcome === 'parried') },
  { id: 'substitution (guard + dash)', group: 'defence', needs: ['guard', 'dash'], states: ON_FOOT, play: (r) => { r.hold('guard'); r.tick(4); r.tap('dash', 2, 2); r.strike(foeOf(r)); r.tick(10); r.release('guard'); r.tick(6); }, ok: (r) => r.trace.seen.has('substitution') },
  { id: 'dodge roll (locked)', group: 'defence', needs: ['lock', 'dash'], states: GROUND, prep: lockOn, play: (r) => { r.stick(1, 0); r.tap('dash', 2, 30); r.stick(0, 0); r.tick(4); }, ok: (r) => r.trace.seen.has('roll') },
  { id: 'lock on', group: 'defence', needs: ['lock'], states: ['standing', 'running', 'air', 'flying', 'swarm', 'low', 'riding'], play: (r) => { r.tap('lock'); r.tick(6); }, ok: (r) => r.trace.seen.has('lock') },
  { id: 'lock off', group: 'defence', needs: ['lock'], states: LOCKABLE, prep: lockOn, play: (r) => { r.tap('lock'); r.tick(6); }, ok: (r, c) => !r.me.lock?.hard && !!c.me.lock?.hard, quiet: true },
  { id: 'lock to the next foe', group: 'defence', needs: ['flick'], states: LOCKABLE, prep: (r) => { r.foe({ ahead: 4, side: 4 }); r.foe({ ahead: 4, side: -4 }); r.tick(2); lockOn(r); }, play: (r) => { r.tap('flick', 4, 6); }, ok: (r, c) => !!r.me.lock?.hard && r.me.lock.actorId !== c.me.lock?.actorId, quiet: true },
  // ── moving ──
  { id: 'jump', group: 'move', needs: ['jump'], states: GROUND, play: (r) => { r.tap('jump', 8, 30); }, ok: (r) => r.trace.states.has('air') },
  { id: 'dash', group: 'move', needs: ['dash'], states: ['standing', 'running', 'swarm', 'low'], play: (r) => { r.stick(0, -1); r.tap('dash', 2, 20); r.stick(0, 0); r.tick(4); }, ok: (r) => r.trace.seen.has('dash') },
  { id: 'air dash', group: 'move', needs: ['jump', 'dash'], states: ON_FOOT, play: (r) => { r.stick(-1, 0); if (r.me.state === 'ground') r.tap('jump', 8, 6); r.tap('dash', 2, 14); r.stick(0, 0); r.tick(4); }, ok: (r, c) => r.trace.topSpeed > c.trace.topSpeed + 1.5 },
  { id: 'sprint (hold dash)', group: 'move', needs: ['dash'], states: ['standing', 'running', 'swarm', 'low'], play: (r) => { r.stick(1, 0); r.hold('dash'); r.tick(70); r.release('dash'); r.stick(0, 0); r.tick(4); }, ok: (r) => r.me.stats.stamina.cur < r.me.stats.stamina.max - 0.5 || r.trace.topSpeed > 9 },
  { id: 'homing dash (double tap, locked)', group: 'move', needs: ['lock', 'dash'], states: ON_FOOT, prep: (r) => { r.foesBack(12); r.foe({ ahead: 7 }); r.tick(2); lockOn(r); }, play: (r) => { r.tap('dash', 2, 5); r.tap('dash', 2, 40); }, ok: (r) => r.trace.seen.has('homingDash') },
  { id: 'homing jump', group: 'move', needs: ['jump'], states: ON_FOOT, prep: (r) => { r.foesBack(12); r.foe({ ahead: 6 }); r.tick(2); }, play: (r) => { r.stick(0, 1); if (r.me.state === 'ground') r.tap('jump', 6, 8); r.tap('jump', 2, 40); r.stick(0, 0); r.tick(4); }, ok: (r) => r.has('homing', (p) => p.actorId === r.place.playerId) },
  { id: 'climb (flight)', group: 'move', needs: ['jump'], states: ['flying'], play: (r) => { r.hold('jump'); r.tick(30); r.release('jump'); r.tick(6); }, ok: (r, c) => r.trace.topVy > c.trace.topVy + 2 },
  { id: 'descend (flight)', group: 'move', needs: ['guard'], states: ['flying'], play: (r) => { r.hold('guard'); r.tick(45); r.release('guard'); r.tick(6); }, ok: (r, c) => r.trace.lowVy < c.trace.lowVy - 2 },
  { id: 'flight burst', group: 'move', needs: ['dash'], states: ['flying'], play: (r) => { r.stick(0, 1); r.tap('dash', 2, 16); r.stick(0, 0); r.tick(4); }, ok: (r, c) => r.trace.topSpeed > c.trace.topSpeed + 8 },
  { id: 'cruise', group: 'move', needs: ['dash'], states: ['flying'], play: (r) => { r.stick(0, 1); r.hold('dash'); r.tick(80); r.release('dash'); r.stick(0, 0); r.tick(4); }, ok: (r) => r.trace.seen.has('flight.cruise') },
  { id: 'rail trick', group: 'move', needs: ['light'], states: ['standing'], here: (r) => r.onRail(), play: (r) => { r.tap('light', 3, 20); }, ok: (r) => r.has('rail:trick') },
  { id: 'hop off a rail', group: 'move', needs: ['jump'], states: ['standing'], here: (r) => r.onRail(), play: (r) => { r.tap('jump', 3, 12); }, ok: (r, c) => (r.has('rail:exit') || r.has('rail:switch')) && !c.has('rail:exit') },
  { id: 'wall run', group: 'move', needs: ['jump'], states: ['standing'], here: (r) => r.atWall(), play: (r) => { r.tap('jump', 3, 3); r.tap('jump', 3, 20); r.stick(0, 0); r.tick(4); }, ok: (r) => r.trace.states.has('wallrun') },
  // ── magic ──
  ...spellMoves,
  { id: 'spell slot step', group: 'magic', needs: ['slotNext'], play: (r) => { r.tap('slotNext', 2, 4); }, ok: (r, c) => r.place.magic.selectedSlot(r.me.id) !== c.place.magic.selectedSlot(c.me.id), quiet: true },
  { id: 'spell slot back', group: 'magic', needs: ['slotPrev'], play: (r) => { r.tap('slotPrev', 2, 4); }, ok: (r, c) => r.place.magic.selectedSlot(r.me.id) !== c.place.magic.selectedSlot(c.me.id), quiet: true },
  { id: 'slow-time', group: 'magic', needs: ['focus'], prep: (r) => { const lo = r.place.loadout(); if (!/^(world|hub)/.test(r.place.id) && !lo.known.includes('mind.slowTime')) (lo.known as string[]).push('mind.slowTime'); }, play: (r) => { r.hold('focus'); r.tick(30); r.release('focus'); r.tick(6); }, ok: (r) => r.trace.seen.has('slow'), shut: (r) => (r.place.loadout().known.includes('mind.slowTime') ? null : 'the story has not taught it') },
  { id: 'slow-time from its slot', group: 'magic', needs: ['cast'], prep: (r) => { equip(r, 'mind.slowTime'); }, play: (r) => { r.hold('cast'); r.tick(30); r.release('cast'); r.tick(6); }, ok: (r) => r.trace.seen.has('slow'), shut: (r) => (r.place.loadout().known.includes('mind.slowTime') ? null : 'the story has not taught it') },
  { id: 'lift: hold it, then throw', group: 'magic', needs: ['cast'], prep: (r) => { equip(r, 'mind.telekinesis'); }, play: (r) => { r.hold('cast'); r.tick(60); r.release('cast'); r.tick(30); }, ok: (r) => r.trace.seen.has('hold') && holdTicks(r) >= 20, shut: (r) => (r.place.loadout().known.includes('mind.telekinesis') ? null : 'the story has not taught it') },
  // ── the partner ──
  { id: 'partner command', group: 'partner', needs: ['partner'], play: (r) => { r.tap('partner', 2, 30); }, ok: (r, c) => r.place.command() !== c.place.command() || r.place.partner()?.id !== c.place.partner()?.id || !!r.place.partner() !== !!c.place.partner(),
    shut: (r) => (r.place.id === 'royale' && (r.me.fusion.active || r.me.ridingId) ? 'the partner is with you already' : null) },
  { id: 'fuse', group: 'partner', needs: ['fuse'], states: ON_FOOT, prep: (r) => { r.me.fusion.meter = 1; }, play: (r) => { r.tap('fuse', 2, 20); }, ok: (r) => r.me.fusion.active, shut: (r) => (r.place.fusionOpen ? null : 'the story opens it at the end of Chapter 1') },
  { id: 'come apart', group: 'partner', needs: ['fuse'], states: ['flying'], play: (r) => { r.tap('fuse', 2, 20); }, ok: (r, c) => !r.me.fusion.active && c.me.fusion.active },
  { id: 'ride', group: 'partner', needs: ['fuse'], states: GROUND, prep: (r) => { r.me.fusion.meter = 0.2; }, play: (r) => { r.tap('fuse', 2, 20); }, ok: (r) => r.has('mount', (p) => p.on === true), shut: rideShut },
  { id: 'ride with the meter full', group: 'partner', needs: ['fuse'], states: ['standing'], prep: (r) => { r.me.fusion.meter = 1; }, play: (r) => { r.tap('fuse', 2, 20); }, ok: (r) => r.has('mount', (p) => p.on === true) || r.me.fusion.active, shut: (r) => (r.place.fusionOpen ? null : rideShut(r)) },
  { id: 'get off', group: 'partner', needs: ['fuse'], states: ['riding'], play: (r) => { r.tap('fuse', 2, 20); }, ok: (r) => r.has('mount', (p) => p.on === false) },
  { id: 'help the partner up', group: 'partner', needs: [], states: ['standing', 'low'], here: (r) => r.place.id !== 'royale', prep: (r) => { const q = r.place.partner(); if (q) q.stats.hp.cur = 0; for (const a of [...r.place.actors.values()]) if (a.id.startsWith('dummy')) { a.pos.x += 300; a.stats.hp.cur = 0; } }, play: (r) => { r.tick(300); }, ok: (r) => r.has('revive') },
  // ── supers ──
  { id: 'special (stick back + heavy)', group: 'super', needs: ['heavy'], states: ['standing', 'running', 'locked', 'low'],   // foes on every side: "back" is toward another one; the lock decides
    prep: (r) => { r.me.stats.special = 0.6; }, play: (r) => { r.stick(0, -1); r.tick(1); r.tap('heavy'); r.stick(0, 0); r.tick(50); }, ok: superOf('special') },
  { id: 'finisher (heavy on a low, staggered foe)', group: 'super', needs: ['heavy'], states: [...GROUND], prep: (r) => { for (const a of dummies(r)) { a.stats.hp.cur = a.stats.hp.max * 0.1; a.stunSec = 2; } }, play: (r) => { r.tap('heavy'); r.tick(50); }, ok: superOf('finisher') },
  { id: 'ultimate (heavy at a full meter)', group: 'super', needs: ['heavy'], states: [...GROUND, 'air', 'flying'], prep: (r) => { r.me.stats.special = 1; }, play: (r) => { r.tap('heavy'); r.tick(60); }, ok: superOf('ultimate') },
  // ── the drive bar's (its switch on) ──
  { id: 'drive special (guard + heavy)', group: 'super', needs: ['guard', 'heavy'], states: ['standing', 'locked', 'swarm'], drive: true, prep: (r) => driveUp(r, 40), play: (r) => { r.hold('guard'); r.tick(8); r.tap('heavy'); r.tick(50); r.release('guard'); r.tick(4); }, ok: viaDrive('SP-01') },
  { id: 'drive finisher (guard + heavy)', group: 'super', needs: ['guard', 'heavy'], states: ['standing', 'locked', 'swarm'], drive: true, prep: (r) => { driveUp(r, 70); for (const a of dummies(r)) a.stats.hp.cur = a.stats.hp.max * 0.2; }, play: (r) => { r.hold('guard'); r.tick(8); r.tap('heavy'); r.tick(50); r.release('guard'); r.tick(4); }, ok: viaDrive('FN-01') },
  { id: 'drive ultimate (guard + hold heavy)', group: 'super', needs: ['guard', 'heavy'], states: ['standing', 'locked', 'swarm'], drive: true, prep: (r) => driveUp(r, 100), play: (r) => { r.hold('guard'); r.tick(8); r.hold('heavy'); r.tick(45); r.release('heavy'); r.tick(50); r.release('guard'); r.tick(4); }, ok: viaDrive('UL-01') },
];

/** Fill the drive bar the way a fight does: parries, as many as it takes. */
function driveUp(r: Run, to: number): void {
  const bus = r.place.bus, me = r.place.playerId, from = foeOf(r)?.id ?? null;
  for (let i = 0; i < 60 && r.place.combat.driveOf(me) < to - 0.01; i++) {
    bus.emit('damage', { tSec: r.place.tSec(), sourceId: from, targetId: me, amount: 0, source: 'strike', element: null, outcome: 'parried', staminaDamage: 0, poiseDamage: 0, staggerSec: 0, launch: false, knockback: null });
  }
}

function rideShut(r: Run): string | null {
  const q = r.place.partner();
  if (!q) return r.place.id === 'royale' ? 'the partner is called first' : 'no partner here';
  if (!r.place.carries()) return 'the partner is too young to carry you';
  return Math.hypot(q.pos.x - r.me.pos.x, q.pos.z - r.me.pos.z) > r.place.movement.params.ride.mountReach ? 'the partner is too far' : null;
}
const dummies = (r: Run) => [...r.place.actors.values()].filter((a) => a.id.startsWith('dummy'));
const foeOf = (r: Run) => dummies(r)[0];
const holdTicks = (r: Run): number => r.held;

// ── running a case ────────────────────────────────────────────────────────────────────────────────────────────────

export type Verdict =
  | 'fires'            // it happened, and the body, an effect and a sound answered
  | 'no body'          // it happened, the body did not move for it
  | 'no effect'
  | 'no sound'
  | 'nothing'          // pressed, and nothing happened, and nothing said why
  | 'shut, silent'     // the story or the place holds it back and does not say so
  | 'shut, says why'
  | 'no button'        // the device has no way to ask for it
  | 'not here';        // the state cannot be reached in this place (flying before the first fusion)

export interface Answer { move: string; place: PlaceId; device: DeviceId; state: FireState; verdicts: Verdict[]; why?: string }

/** Put the player in a state, through their own buttons. False when the place cannot give it. */
function enter(r: Run, s: FireState): boolean {
  const a = r.me;
  switch (s) {
    case 'standing': r.foe(); r.tick(4); return true;
    case 'low': r.foe(); r.tick(2); a.stats.energy.cur = 2; return true;
    case 'running': r.stick(0, 1); r.tick(30); r.foe({ ahead: 2.6 }); r.tick(1); return true;
    case 'air': r.foe(); r.setupTap('jump', 6, 4); return r.me.state === 'air';
    case 'locked': r.foe(); r.tick(2); r.setupTap('lock'); return !!r.me.lock?.hard;
    case 'swarm': for (let i = 0; i < 8; i++) r.foe({ ahead: Math.cos((i / 8) * Math.PI * 2) * 1.8, side: Math.sin((i / 8) * Math.PI * 2) * 1.8, def: 'swarm' }); r.tick(4); return true;
    case 'riding': {
      a.fusion.meter = 0.2;
      if (!r.place.partner()) r.setupTap('partner', 2, 6);
      r.setupTap('fuse', 2, 10); if (r.me.state !== 'riding') return false; r.foe(); r.tick(2); return true;
    }
    case 'flying': {
      a.fusion.meter = 1; a.stats.energy.cur = a.stats.energy.max;
      r.setupTap('fuse', 2, 6);
      if (!r.me.fusion.active) return false;
      r.setupTap('jump', 8, 4); r.setupTap('jump', 20, 4);
      if (r.me.state !== 'flight') return false;
      r.tick(30);   // the take-off's rise is over: a hover
      const f = r.foe(); f.pos.y = r.me.pos.y; f.canFly = true; f.wantsFlight = true; f.state = 'flight';
      r.me.stats.energy.cur = r.me.stats.energy.max; r.me.fusion.remainingSec = 60;
      r.tick(2); return true;
    }
  }
}

export interface FireOptions { scene: () => Scene | null; walk?: WalkFilters }

export function fire(move: Move, place: PlaceId, device: DeviceId, state: FireState, o: FireOptions): Answer {
  if (move.stick) {
    setFeelUser(true); setFeelSession(null); setFeelOverride('combat.stickStrikesV1', 1);
    try { return fireCase(move, place, device, state, o); } finally { setFeelOverride('combat.stickStrikesV1', STICK_STRIKES_V1); setFeelUser(false); }
  }
  if (!move.drive) return fireCase(move, place, device, state, o);
  setCombatSlice2ServerFlags({ combatBars: true, combatEnergy: true });   // the drive bar needs the bars switch too
  try { return fireCase(move, place, device, state, o); } finally { resetCombatSlice2ServerFlags(); }
}

function fireCase(move: Move, place: PlaceId, device: DeviceId, state: FireState, o: FireOptions): Answer {
  const out: Answer = { move: move.id, place, device, state, verdicts: [] };
  const go = (press: boolean): Run | null => {
    const r = new Run(openPlace(place, o.walk ?? PASS), device, press, o.scene());
    if (move.group !== 'partner' && state !== 'riding' && state !== 'flying') r.partnerAway();   // its own blows are not the press's answer
    if (!enter(r, state)) { r.dispose(); return null; }
    if (state !== 'low') { r.me.stats.energy.cur = r.me.stats.energy.max; }
    if (move.here && !move.here(r)) { r.dispose(); return null; }   // the place has no rail / wall
    move.prep?.(r);
    if (state === 'low') r.me.stats.energy.cur = 2;
    r.mark();
    move.play(r);
    r.close();
    return r;
  };
  const control = go(false);
  if (!control) { out.verdicts.push('not here'); return out; }
  const r = go(true)!;
  try {
    if (move.needs.some((v) => !r.hand.has(v))) { out.verdicts.push('no button'); return out; }
    if (!move.ok(r, control)) {
      const said = [...r.trace.said].find((x) => !control.trace.said.has(x)) ?? null;
      const shut = WALK_PLACES.has(place) ? 'the place has no fights' : move.shut?.(r) ?? (state === 'low' && (move.group === 'magic' || move.id === 'substitution (guard + dash)' || move.id === 'fuse') ? 'no energy' : null);
      out.verdicts.push(shut ? (said ? 'shut, says why' : 'shut, silent') : 'nothing');
      if (shut) out.why = said ?? shut;
      return out;
    }
    if (!move.quiet) {
      // a move with no button (standing beside the partner) happens in both runs: there is nothing to take away
      const rest = move.needs.length ? control.trace : null;
      if (![...r.trace.clips].some((c) => !rest?.clips.has(c))) out.verdicts.push('no body');
      if (r.trace.effects <= (rest?.effects ?? 0) && r.trace.shapes <= (rest?.shapes ?? 0)) out.verdicts.push('no effect');
      const more = Object.entries(r.trace.sounds).some(([k, n]) => !/step/.test(k) && n > (rest?.sounds[k] ?? 0));
      if (!more) out.verdicts.push('no sound');
    }
    if (!out.verdicts.length) out.verdicts.push('fires');
    return out;
  } finally { r.dispose(); control.dispose(); }
}
