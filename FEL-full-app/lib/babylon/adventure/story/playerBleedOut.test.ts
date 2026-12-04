// PLAYTHROUGH-OWN-1: the player's bleed-out respawn is the HOST's write (the events stage, like a fall), never the
// partner system's. Found by playthrough.test.ts's field-ownership check on Node 26: in Chapter 1's boss fight the whole
// party was knocked out, nobody could revive the player, and after BLEED_OUT_SEC the partner system's own step
// (stepRevive → onBleedOut) ran the story runtime's respawnParty, which wrote the player's pos / vel / facingYaw / state /
// stateSec from inside the partner's step. The partner system now only REQUESTS it (StoryRuntime.bledOut queues); the
// runtime's events stage applies it. This file is new; the playthrough test and its allowed() are untouched.
import { describe, expect, it } from 'vitest';
import type { AdventureActor, AdventureBus } from '../contracts';
import { BLEED_OUT_SEC } from '@/lib/babylon/core/OnslaughtCore';
import { findSpawn } from '../world/story/storyMap';
import { playthroughSave } from './playthrough';
import { StorySession } from './session';

type Writer = 'host' | 'movement' | 'combat' | 'partner';
interface Write { writer: Writer; actor: AdventureActor; path: string; was: unknown; now: unknown }
const OWNER_OF_SYSTEM: Record<string, Writer> = {
  'adventure.movement': 'movement', 'adventure.combat': 'combat', 'adventure.magic': 'combat',
  'adventure.partner': 'partner', 'adventure.stats': 'partner',
};
/** The movement fields a respawn writes (contracts.ts: movement's). */
const MOVEMENT_FIELD = /^(pos|vel)(\.|$)|^(facingYaw|state|stateSec)$/;

// the same recording proxy as playthrough.test.ts: every changed field is logged with who was stepping
function tracker() {
  const state = { writer: 'host' as Writer };
  const writes: Write[] = [];
  const proxies = new WeakMap<object, unknown>();
  const wrap = <T extends object>(raw: T, path: string, actor: () => AdventureActor): T => {
    const hit = proxies.get(raw);
    if (hit) return hit as T;
    const px = new Proxy(raw, {
      get(t, k, r) {
        const v = Reflect.get(t, k, r);
        if (v && typeof v === 'object' && typeof k === 'string' && !Array.isArray(v)) return wrap(v as object, path ? `${path}.${k}` : k, actor);
        return v;
      },
      set(t, k, v) {
        const p = typeof k === 'string' ? (path ? `${path}.${k}` : k) : String(k);
        const was = Reflect.get(t, k);
        if (!Object.is(was, v)) writes.push({ writer: state.writer, actor: actor(), path: p, was, now: v });
        return Reflect.set(t, k, v);
      },
    });
    proxies.set(raw, px);
    return px;
  };
  const instrument = (a: AdventureActor): AdventureActor => { let self: AdventureActor; self = wrap(a, '', () => self); return self; };
  return { instrument, writes, state };
}

// charge a write to the system whose step is running (and a bus handler registered inside a step to that system)
function attribute(systems: readonly { id: string; step: (...a: never[]) => void }[], bus: AdventureBus, st: { writer: Writer }): void {
  let stepping: Writer = 'host';
  for (const sys of systems) {
    const owner = OWNER_OF_SYSTEM[sys.id] ?? 'host';
    const step = sys.step.bind(sys) as (...a: unknown[]) => void;
    (sys as { step: (...a: unknown[]) => void }).step = (...a: unknown[]) => {
      const was = st.writer; st.writer = owner; stepping = owner;
      try { step(...a); } finally { st.writer = was; stepping = 'host'; }
    };
  }
  const on = bus.on.bind(bus);
  (bus as { on: AdventureBus['on'] }).on = ((name: never, fn: (p: unknown) => void) => {
    const owner = stepping;
    return on(name, ((p: unknown) => {
      const was = st.writer;
      if (owner !== 'host') st.writer = owner;
      try { fn(p); } finally { st.writer = was; }
    }) as never);
  }) as AdventureBus['on'];
}

/** A story session (no chapter running: the sim steps every tick) with the party knocked out in Chapter 1's arena, the
 *  checkpoint at the arena's spawn, and the partner as down as the player (so no revive channel can ever complete). */
function koedParty() {
  const tr = tracker();
  const s = new StorySession({ save: playthroughSave(), seed: 7, instrument: tr.instrument });
  attribute(s.host.systems, s.host.bus, tr.state);
  const arena = findSpawn(s.map, 'w1.arena');
  if (!arena) throw new Error('w1.arena spawn missing');
  s.host.save.story.checkpoint = { worldId: arena.worldId, spawnId: 'w1.arena' };
  const p = s.host.player, q = s.host.partnerActor!;
  for (let i = 0; i < 3; i++) s.tick();                    // the systems register the bodies (the stats system seeds hp on its first steps)
  p.pos.x = -0.423; p.pos.y = 0; p.pos.z = -135.644;       // where the boss fight left the player (the playthrough's log)
  q.pos.x = -0.679; q.pos.y = 0; q.pos.z = -133.01;
  for (const a of [p, q]) { a.stats.hp.cur = 0; a.state = 'ko'; a.stateSec = 0; }
  return { s, tr, p, q, spawn: arena.spawn };
}

describe('the player bleeding out (PLAYTHROUGH-OWN-1)', () => {
  it('stands the player up at the checkpoint after BLEED_OUT_SEC, and every one of those writes is the host\'s', () => {
    const { s, tr, p, q, spawn } = koedParty();
    expect(spawn.pos.z).toBe(-172);                          // Chapter 1's arena checkpoint (world1.ts)
    tr.writes.length = 0;                                    // the set-up above is the test's, not a system's
    const t0 = s.host.tSec;
    let ticks = 0;
    for (; ticks < Math.round((BLEED_OUT_SEC + 5) * 60) && s.runtime.respawns === 0; ticks++) s.tick();
    // not early: it takes the full 30 s down, and nothing moved the player before that
    expect(s.runtime.respawns).toBe(1);
    expect(s.host.tSec - t0).toBeGreaterThanOrEqual(BLEED_OUT_SEC - 1e-6);
    expect(s.host.tSec - t0).toBeLessThan(BLEED_OUT_SEC + 0.2);
    for (let i = 0; i < 12; i++) s.tick();                   // the revive event is applied on combat's next step
    // stood up, still, at the checkpoint
    expect(p.state).toBe('ground');
    expect(p.stats.hp.cur).toBeGreaterThan(0);
    expect(p.pos.x).toBeCloseTo(spawn.pos.x, 3);
    expect(p.pos.z).toBeCloseTo(spawn.pos.z, 3);
    expect(Math.hypot(q.pos.x - spawn.pos.x, q.pos.z - spawn.pos.z)).toBeLessThan(3);   // the partner beside it
    // the place writes are charged to the host (a spawn's writes) …
    const mine = tr.writes.filter((w) => w.actor.kind === 'player' && MOVEMENT_FIELD.test(w.path));
    const hostPlace = mine.filter((w) => w.writer === 'host');
    expect(hostPlace.some((w) => w.path === 'pos.z' && w.was !== w.now && w.now === spawn.pos.z)).toBe(true);
    expect(hostPlace.some((w) => w.path === 'state' && w.was === 'ko' && w.now === 'ground')).toBe(true);
    // … and none is the partner's
    expect(mine.filter((w) => w.writer === 'partner').map((w) => `partner wrote player.${w.path}: ${String(w.was)} → ${String(w.now)}`)).toEqual([]);
  });

  it('the partner system only requests it: nothing of the player changes until the events stage', () => {
    const { s, tr, p, spawn } = koedParty();
    tr.writes.length = 0;
    const was = { x: p.pos.x, z: p.pos.z, state: p.state };
    s.runtime.bledOut(s.host.playerId);                      // what stepRevive does when DownRevive.bledOut fires
    expect(s.runtime.respawns).toBe(0);
    expect({ x: p.pos.x, z: p.pos.z, state: p.state }).toEqual(was);
    expect(tr.writes.filter((w) => w.actor.kind === 'player')).toEqual([]);
    s.tick();                                                // the host's events stage applies it
    expect(s.runtime.respawns).toBe(1);
    expect(p.pos.z).toBe(spawn.pos.z);
    expect(p.state).toBe('ground');
    s.tick();
    expect(s.runtime.respawns).toBe(1);                      // once: a request is not applied twice
  });
});
