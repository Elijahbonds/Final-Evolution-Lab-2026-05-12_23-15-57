/**
 * Chapter 1, played by a script (Phase B's proof: "a headless scripted playthrough of Chapter 1 start → boss →
 * fusion → flight unlocked → back at the hub, deterministic from a seed, finite, within budget"). It plays like a
 * person with a pad, through the REAL input path: FelInput events into story/input (the scene's tap / hold / choice, or
 * the Adventure's mapper), the mapper into the host, the host stepping all five systems, the story runtime and the
 * chapter runner on top. The camera is held looking +z, so the stick is the world direction.
 *
 * Per beat it does what the beat asks: taps through the scenes (and holds to skip one, and moves a choice's
 * highlight), walks into the hub's gate, grinds the rail, runs the wall and kicks off it, homes along the wisps, fights
 * the camps and the bosses (lock, light-light-heavy, a guard on a tell, the learned bolt), and flies home fused. AdventureMode's
 * `?demo=1` runs the same driver live in the page. Pure (no Babylon), deterministic from the seed.
 */

import type { FelInput } from '@/lib/babylon/core/InputBus';
import { emptyAdventureSave, type AdventureActor, type AdventureSave, type MovementState } from '../contracts';
import { createInputMapper, type InputMapper } from '../host/inputMap';
import { partnerFromPick, type PartnerPick } from './party';
import { StorySession, type StorySessionOptions } from './session';
import { routeStoryInput, settleStoryInput, storyInputState, type StoryInputState } from './input';
import { W1_WALL } from '../world/ch1/world1';
import { isAnchorId } from '../world/ch2/bestiary';
import { W2_COURTS, W2_WALL, type CourtSpec } from '../world/ch2/world2';
import { courtNear, insideRing, ringRoute, rimTarget, type XZ } from './playthroughCh2';
import { chapterDoneFlag, FLAG_FLIGHT_UNLOCKED, FLAG_FUSION_UNLOCKED } from './flags';
import { CH2 } from './ch2';
import type { StoryBeat } from './format';

/** quality pass 24: how far over its landing's height a scripted flight climbs before it flies the line (the hub's upper level is 8 m). */
const FLY_OVER_M = 13;

export interface PlaythroughDriver {
  /** Send this step's input (call once before each session.tick()). */
  step(): void;
  /** What the script is doing now. */
  doing(): string;
  readonly mapper: InputMapper;
}

/** A first-run save with a partner picked (the headless stand-in for the picker). */
export function playthroughSave(pick: PartnerPick = { kind: 'creature', speciesId: 'strideraptor' }): AdventureSave {
  const s = emptyAdventureSave(0);
  s.partner = partnerFromPick(pick);
  return s;
}

/** lane/story-ch2: a save that has played Chapter 1 (its done flag, fusion and flight, the partner's bolt, a stance), for Chapter 2. */
export function playthroughSaveCh2(stance: 'lead' | 'together' = 'lead', pick?: PartnerPick): AdventureSave {
  const s = playthroughSave(pick);
  Object.assign(s.story.flags, { [chapterDoneFlag('ch01')]: true, [FLAG_FUSION_UNLOCKED]: true, [FLAG_FLIGHT_UNLOCKED]: true, 'ch01.stance': stance, 'learned:bolt': true });
  const bolt = `bolt.${s.partner?.element ?? 'light'}`;
  s.player.spells.known.push(bolt);
  s.player.spells.equipped[0] = bolt;
  s.story.worldsVisited.push('hub', 'w1');
  s.story.checkpoint = { worldId: 'hub', spawnId: 'hub.home' };
  return s;
}

export function createPlaythroughDriver(session: StorySession, mapper: InputMapper, st: StoryInputState = storyInputState()): PlaythroughDriver {
  const host = session.host, runner = session.runner;
  const P = (): AdventureActor => host.player;
  let tick = 0;
  let doing = 'start';
  const later: [number, () => void][] = [];
  const after = (n: number, fn: () => void) => later.push([tick + n, fn]);
  const send = (e: FelInput) => routeStoryInput(e, runner, mapper, st);
  const stick = (x: number, z: number) => {
    const l = Math.hypot(x, z), k = l > 1 ? 1 / l : 1;
    send({ t: 'stick', side: 'L', x: x * k, y: -z * k });
  };
  // a person steps round what blocks them: no progress for a second while pushing on → sidestep for half a second
  let stuckT = 0, sideUntil = -1, sideDir = 1;
  const lastPos = { x: 0, z: 0 };
  const towards = (tx: number, tz: number, mag = 1) => {
    const p = P();
    const dx = tx - p.pos.x, dz = tz - p.pos.z, l = Math.hypot(dx, dz) || 1;
    const moved = Math.hypot(p.pos.x - lastPos.x, p.pos.z - lastPos.z);
    lastPos.x = p.pos.x; lastPos.z = p.pos.z;
    if (mag > 0.3 && l > 2 && moved < 0.01 && p.state === 'ground') stuckT++; else stuckT = 0;
    if (stuckT > 60) { stuckT = 0; sideUntil = tick + 30; sideDir = -sideDir; }
    let ux = dx / l, uz = dz / l;
    if (tick < sideUntil) { const sx = -uz * sideDir, sz = ux * sideDir; ux = sx * 0.9 - ux * 0.3; uz = sz * 0.9 - uz * 0.3; }
    stick(ux * mag, uz * mag);
    return l;
  };
  const btn = (b: 'A' | 'B' | 'X' | 'Y' | 'L1' | 'R1', down: boolean) => send({ t: 'button', btn: b, pressed: down });
  const tap = (b: 'A' | 'B' | 'X' | 'Y' | 'L1' | 'R1', hold = 2) => { btn(b, true); after(hold, () => btn(b, false)); };
  const trig = (v: number) => send({ t: 'trigger', side: 'R', value: v });
  const dpad = (dir: 'up' | 'down' | 'left' | 'right', down: boolean) => send({ t: 'dpad', dir, pressed: down });
  const state = (): MovementState => P().state;

  // the scene's taps: one every TAP_EVERY ticks once a line is fully shown; one scene is skipped with a hold
  let sceneTapAt = 0;
  let skippedOne = false;
  let choiceMoved = false;
  let lastCast = -99, guardUntil = -1, retry = -99, phaseT = 0, phaseOf = '';

  const nearestHostile = (maxM = 80): AdventureActor | null => {
    let best: AdventureActor | null = null, bd = maxM;
    for (const a of host.world.actors.values()) {
      if ((a.kind !== 'monster' && a.kind !== 'boss') || !(a.stats.hp.cur > 0) || isAnchorId(a.id)) continue;   // lane/story-ch2: every anchor, not only wisps
      const d = Math.hypot(a.pos.x - P().pos.x, a.pos.z - P().pos.z);
      if (d < bd) { bd = d; best = a; }
    }
    return best;
  };

  const fight = (t: number, press?: () => 'X' | 'Y') => {
    const p = P();
    // lane/story: a resumed save can start a fight beat from an earlier checkpoint, out of sight of the camp (Chapter 1 at b10-learn
    // resumes at camp 1, ~110 m short of camp 2): a person walks on toward the fight, so the script does too
    const m = nearestHostile() ?? nearestHostile(400);
    if (!m) { stick(0, 0); return; }
    // lock the fight's target (a lock that landed on a wisp, or on a body that is down, is let go and taken again)
    const locked = p.lock?.hard ? host.world.actors.get(p.lock.actorId) : undefined;
    const lockOk = !!locked && locked.stats.hp.cur > 0 && !isAnchorId(locked.id);
    if (!lockOk && tick % 20 === 0) tap('R1');
    const lk = lockOk ? locked! : m;
    const d = Math.hypot(lk.pos.x - p.pos.x, lk.pos.z - p.pos.z);
    const reach = 1.4 + lk.radius;
    if (d > reach) towards(lk.pos.x, lk.pos.z, d > 8 ? 1 : 0.8); else stick(0, 0);
    // guard a swing that is about to land on us (the tell is A2's telegraph)
    for (const a of host.world.actors.values()) {
      if (a.kind !== 'monster' && a.kind !== 'boss') continue;
      const tel = host.combat.telegraphOf(a.id);
      if (!tel || tel.phase !== 'windup') continue;
      if (Math.hypot(p.pos.x - a.pos.x, p.pos.z - a.pos.z) > tel.range + 1.5) continue;
      if ((1 - tel.t01) * tel.tellSec < 0.12 && t > guardUntil) { btn('L1', true); guardUntil = t + 0.45; after(24, () => btn('L1', false)); }
    }
    if (t < guardUntil) return;
    // light, light, heavy: a press every 0.3 s in reach
    if (tick % 18 === 0 && d < reach + 1.2) tap(press ? press() : Math.floor(tick / 18) % 3 === 2 ? 'Y' : 'X');
    if (session.save.player.spells.known.length && t - lastCast > 2.5 && d < 14 && p.stats.energy.cur > 30) { lastCast = t; trig(1); after(2, () => trig(0)); }
  };


  // ── lane/story-ch2: Chapter 2's beats ──
  let routeKey = '', route: XZ[] = [], castDone = false, strIx = 0, strAt = 0, shotRim: string | null = null, homed = false, unfuseAt = -99;
  /** A shooter's strings for the shadow's read (phase 2): each differs from the last in its first two presses. */
  const STRINGS: ('X' | 'Y')[][] = [['X', 'X', 'Y'], ['X', 'Y', 'X'], ['Y', 'X', 'X'], ['X', 'Y', 'Y']];
  const varied = (): 'X' | 'Y' => {
    const s = STRINGS[strIx % STRINGS.length], k = strAt++;
    if (strAt >= s.length) { strAt = 0; strIx++; }
    return s[k];
  };
  const follow = (key: string, mk: () => XZ[], mag = 1): void => {
    const p = P();
    if (key !== routeKey) { routeKey = key; route = mk(); }
    while (route.length > 1 && Math.hypot(route[0].x - p.pos.x, route[0].z - p.pos.z) < 1.5) route.shift();
    const w = route[0];
    if (w) towards(w.x, w.z, mag); else stick(0, 0);
  };
  const shoot = (c: CourtSpec, bt: number): void => {
    const p = P();
    if (state() === 'ground' && !insideRing(p.pos, c)) { follow(`in:${c.id}`, () => ringRoute(p.pos, { x: c.x, z: c.z }, c)); return; }
    routeKey = '';
    // a lock held from the fight (the shadow's phase 2) would pull every homing jump onto the body: a person lets it go to shoot
    if (p.lock?.hard && !p.lock.actorId.startsWith('rim.') && tick % 20 === 0) tap('R1');
    const rims: { id: string; pos: AdventureActor['pos'] }[] = [];
    for (const a of host.world.actors.values()) if (a.id.startsWith(`rim.${c.id}.`)) rims.push(a);
    // the rim to shoot at: kept until you are under it (then the far one), so the run does not flip between them
    let r = rims.find((x) => x.id === shotRim) ?? null;
    if (!r || (state() === 'ground' && Math.hypot(r.pos.x - p.pos.x, r.pos.z - p.pos.z) < 3)) { r = rimTarget(p.pos, c, rims); shotRim = r?.id ?? null; }
    if (!r) { towards(c.x, c.z); return; }
    const d = Math.hypot(r.pos.x - p.pos.x, r.pos.z - p.pos.z);
    if (state() === 'ground') {
      homed = false;
      towards(r.pos.x, r.pos.z);
      if (d < 7.5 && d > 3 && bt - retry > 0.8) { retry = bt; btn('A', true); after(12, () => btn('A', false)); }
    } else {
      // one homing a jump (a shot): jump, home onto the rim, land; never a bounce chain on the same rim
      towards(r.pos.x, r.pos.z, 0.6);
      if (!homed && p.vel.y < 1 && bt - retry > 0.25) { retry = bt; homed = true; tap('A'); }
    }
  };
  // Timeout (slow-time) is held focus, the L trigger (host/inputMap.ts), not a slot cast
  const castTimeout = (): boolean => {
    if (!session.save.player.spells.known.includes('mind.slowTime')) return true;
    send({ t: 'trigger', side: 'L', value: 1 }); after(30, () => send({ t: 'trigger', side: 'L', value: 0 }));
    return true;
  };
  const ch2 = (b: StoryBeat, bt: number, t: number): void => {
    const p = P(), dir = session.ch2;
    // the fused flight up to the gate ends on foot (§3.2 beat 2): past the gate, a person lets the fusion go (the fuse button)
    if (b.kind !== 'travel' && p.fusion.active && state() === 'ground' && t - unfuseAt > 2) { unfuseAt = t; dpad('down', true); after(2, () => dpad('down', false)); }
    const park = W2_COURTS.park, ev = W2_COURTS.event;
    switch (b.kind) {
      case 'travel': {
        // beat 2: fused, fly up to the hub's upper level, set down, walk into the gate
        doing = `up to the gate (${state()})`;
        const g = { x: 0, y: 8, z: 30 };
        if (state() === 'flight') {
          const dz = g.z - p.pos.z;
          send({ t: 'stick', side: 'L', x: Math.max(-1, Math.min(1, -p.pos.x * 0.2)), y: dz > 3 ? -0.8 : 0 });
          btn('A', p.pos.y < 11);
          btn('L1', p.pos.z > 24 && p.pos.y > 8.4);
        } else if (p.pos.y > 7) { btn('A', false); btn('L1', false); towards(g.x, g.z, 0.6); }
        else if (p.fusion.active) {
          btn('L1', false); stick(0, 0.4);
          if (state() === 'ground' && bt - retry > 1) { retry = bt; tap('A', 3); after(10, () => tap('A', 3)); }
        } else stick(0, 0);
        break;
      }
      case 'court': {
        const f = dir?.view().friend;
        if (b.giveAndGo && f && !f.passed) { doing = 'to the friend'; follow('friend', () => ringRoute(p.pos, f.pos, ev)); break; }
        const c = b.targets === 'w2.rims.event' ? ev : park;
        doing = `shoot ${c.id} (${state()})`;
        shoot(c, bt);
        break;
      }
      case 'objective': {
        const g = b.goal;
        if (g.type === 'storm') { doing = `hold the court ${(dir?.light01 ?? 0).toFixed(2)}`; shoot(park, bt); break; }
        if (g.type === 'callers') {
          const c = g.callers.includes('caller.first') ? park : ev;
          const v = dir?.view();
          const open = v?.callers.find((x) => g.callers.includes(x.id) && x.state !== 'answered' && x.state !== 'quiet');
          const answered = v ? v.callers.filter((x) => g.callers.includes(x.id) && x.state === 'answered').length : 0;
          // the exam: answer one, steady the court with Timeout, answer the other
          if (!castDone && answered >= 1 && session.save.player.spells.known.includes('mind.slowTime')) { doing = 'Timeout'; stick(0, 0); castDone = castTimeout(); break; }
          if (open) {
            const to: XZ = open.state === 'calling' ? open.pos : open.state === 'carrying' ? open.drop : { x: c.x, z: c.z };
            doing = `${open.id} ${open.state}`;
            follow(`${open.id}:${open.state}`, () => ringRoute(p.pos, to, c));
            break;
          }
          doing = `play the light up ${(dir?.light01 ?? 0).toFixed(2)}`;
          shoot(c, bt);
          break;
        }
        if (g.type === 'reach') { doing = `the wall (${state()})`; wallRun(bt); break; }
        stick(0, 0);
        break;
      }
      case 'fight': case 'boss': {
        if (b.encounterId === 'w2.shadow' && dir && dir.shadowPhase !== 2) { doing = `shadow ${dir.shadowPhase}: shoot`; shoot(ev, bt); break; }
        doing = `fight ${b.id}`;
        fight(t, b.encounterId === 'w2.shadow' ? varied : undefined);
        break;
      }
      default: stick(0, 0);
    }
  };
  /** Beat 9: Chapter 1's wall run and chain, 650 m north (world2.ts W2_FROM_W1_DZ), from the park court. */
  const wallRun = (bt: number): void => {
    const p = P(), W = W2_WALL, z0 = W.z0;   // W1's thresholds, shifted: −428 → z0 + 2 …
    if (state() === 'ground' && insideRing(p.pos, W2_COURTS.park)) { follow('out:park', () => ringRoute(p.pos, { x: 0, z: 216 }, W2_COURTS.park)); return; }
    if (p.pos.z < W.z1 - 8) {   // up to the ledge (z 246)
      if (state() === 'wallrun') { stick(0.3, 1); if (p.stateSec > 0.8) tap('A'); return; }
      if (state() === 'air') {
        stick(0, 1);
        if (W.x0 - p.pos.x < 1.6 && p.pos.z < z0 + 30 && p.vel.y > -2) tap('A');
        else if (p.pos.z > z0 + 18 && p.pos.z < z0 + 26 && p.vel.y < 0 && bt - retry > 0.5) { retry = bt; tap('B'); }
        return;
      }
      if (p.pos.z < z0 + 2) stick(Math.max(-1, Math.min(1, (3.6 - p.pos.x) * 0.6)), 1);
      else { stick(0.8, 1); if (W.x0 - p.pos.x < 3.2 && p.pos.z > z0 + 4 && bt - retry > 0.6) { retry = bt; btn('A', true); after(10, () => btn('A', false)); } }
      return;
    }
    // the chain over the chasm (W1's −376..−371 → 274..279), then on to the district
    if (state() === 'ground') {
      if (p.pos.z > 304) { towards(0, 312); return; }
      stick(Math.max(-1, Math.min(1, -p.pos.x * 0.8)), 1);
      if (p.pos.z > 274 && p.pos.z < 279 && bt - retry > 0.8) { retry = bt; btn('A', true); after(12, () => btn('A', false)); }
    } else {
      stick(0, 1);
      if (p.vel.y < 1 && bt - retry > 0.25) { retry = bt; tap('A'); }
    }
  };

  // ── quality pass 24: Chapter 3's scaffold and the side stories (any chapter that is not Chapter 1 or 2) ──
  // No beat ids are read here: a beat is played by its kind and the place it names, so a new side story needs no new script.
  const spawnAt = (spawnId: string, worldId?: string): XZ & { y: number } | null => {
    for (const w of session.map.worlds.values()) {
      if (worldId && w.id !== worldId) continue;
      const sp = w.spawns[spawnId];
      if (sp) return sp.pos;
    }
    return null;
  };
  const inW2 = (q: XZ): boolean => { const a = session.map.worlds.get(CH2.worldId)?.area; return !!a && q.z >= a.minZ && q.z <= a.maxZ && q.x >= a.minX && q.x <= a.maxX; };
  const walkTo = (key: string, to: XZ): void => {
    const p = P();
    if (inW2(to) && inW2(p.pos)) follow(key, () => ringRoute(p.pos, to, courtNear(to))); else towards(to.x, to.z);
  };
  const generic = (b: StoryBeat, bt: number, t: number): void => {
    const p = P();
    // a fused flight ends on foot: once down and past the travel beat, a person lets the fusion go
    if (b.kind !== 'travel' && p.fusion.active && state() === 'ground' && t - unfuseAt > 2) { unfuseAt = t; dpad('down', true); after(2, () => dpad('down', false)); }
    switch (b.kind) {
      case 'travel': {
        if (b.via === 'gate') {
          const g = b.gateId ? session.gates.spec(b.gateId) : null;
          if (!g) { stick(0, 0); break; }
          if (g.pos.y < 4) { doing = `to ${g.id}`; towards(g.pos.x, g.pos.z); break; }
          // a gate on the hub's upper level: fused, fly up, set down, walk in (Chapter 2's beat 2, the same presses)
          doing = `up to ${g.id} (${state()})`;
          if (state() === 'flight') {
            const dz = g.pos.z - p.pos.z;
            send({ t: 'stick', side: 'L', x: Math.max(-1, Math.min(1, (g.pos.x - p.pos.x) * 0.2)), y: dz > 3 ? -0.8 : 0 });
            btn('A', p.pos.y < g.pos.y + 3);
            btn('L1', p.pos.z > g.pos.z - 6 && p.pos.y > g.pos.y + 0.4);
          } else if (p.pos.y > g.pos.y - 1) { btn('A', false); btn('L1', false); towards(g.pos.x, g.pos.z, 0.6); }
          else if (p.fusion.active) {
            btn('L1', false); stick(0, 0.4);
            if (state() === 'ground' && bt - retry > 1) { retry = bt; tap('A', 3); after(10, () => tap('A', 3)); }
          } else stick(0, 0);
          break;
        }
        // a flight to a spawn: take off, climb clear of what lies between, fly the line, let down over the landing
        const to = spawnAt(b.to.spawnId, b.to.worldId);
        if (!to) { stick(0, 0); break; }
        const dz = to.z - p.pos.z, far = Math.abs(dz);
        doing = `fly to ${b.to.spawnId} (${state()})`;
        if (state() === 'flight') {
          send({ t: 'stick', side: 'L', x: Math.max(-1, Math.min(1, (to.x - p.pos.x) * 0.2)), y: far > 6 ? -Math.sign(dz) : 0 });
          btn('A', far > 30 && p.pos.y < to.y + FLY_OVER_M);
          btn('L1', far <= 14);
        } else if (p.fusion.active) {
          btn('L1', false); stick(0, 0);
          if (state() === 'ground' && bt - retry > 1) { retry = bt; tap('A', 3); after(10, () => tap('A', 3)); }
        } else stick(0, 0);
        break;
      }
      case 'objective': {
        if (b.goal.type === 'gate') { const g = session.gates.spec(b.goal.gateId); doing = `to ${b.goal.gateId}`; if (g) towards(g.pos.x, g.pos.z); else stick(0, 0); break; }
        if (b.goal.type === 'reach') {
          const to = spawnAt(b.goal.spawnId);
          doing = `walk to ${b.goal.spawnId}`;
          if (to) walkTo(`reach:${b.id}`, to); else stick(0, 0);
          break;
        }
        stick(0, 0);
        break;
      }
      case 'fight': case 'boss': doing = `fight ${b.id}`; fight(t); break;
      default: stick(0, 0);
    }
  };
  /** Free roam: walk to the side story that waits (leaving its spot first, as its start asks), and stand there. */
  const toOffer = (): boolean => {
    const off = session.side?.offer();
    if (!off) return false;
    doing = `to side story ${off.story.id}`;
    const d = Math.hypot(off.pos.x - P().pos.x, off.pos.z - P().pos.z);
    if (!leftOffer.has(off.story.id)) {
      if (d > off.radiusM + 1) leftOffer.add(off.story.id);
      else { towards(off.pos.x + off.radiusM + 4, off.pos.z); return true; }
    }
    // from another world: through that world's gate that leads to the offer's world (World 2's two gates lead home)
    const here = worldOf(P().pos), there = worldOf(off.pos);
    if (here && there && here !== there) {
      let best: XZ | null = null, bd = Infinity;
      for (const g of session.map.worlds.get(here)?.gates ?? []) {
        if (g.to?.worldId !== there) continue;
        const gd = Math.hypot(g.pos.x - P().pos.x, g.pos.z - P().pos.z);
        if (gd < bd) { bd = gd; best = g.pos; }
      }
      if (best) { walkTo(`offer-gate:${off.story.id}`, best); return true; }
    }
    if (d > off.radiusM * 0.4) walkTo(`offer:${off.story.id}`, off.pos); else stick(0, 0);
    return true;
  };
  const worldOf = (q: XZ): string | null => {
    for (const w of session.map.worlds.values()) if (q.x >= w.area.minX && q.x <= w.area.maxX && q.z >= w.area.minZ && q.z <= w.area.maxZ) return w.id;
    return null;
  };
  const leftOffer = new Set<string>();

  const driver: PlaythroughDriver = {
    mapper,
    doing: () => doing,
    step(): void {
      for (let i = later.length - 1; i >= 0; i--) if (later[i][0] <= tick) { const fn = later[i][1]; later.splice(i, 1); fn(); }
      settleStoryInput(runner, mapper, st);
      const b = runner.beat;
      const t = host.tSec;
      if (b && b.id !== phaseOf) { phaseOf = b.id; phaseT = t; retry = -99; }
      const bt = t - phaseT;
      if (!b || runner.done) { if (!toOffer()) { doing = 'free'; stick(0, 0); } tick++; return; }
      if (runner.blocking) {
        doing = `scene ${b.id}`;
        const v = runner.view();
        // hold to skip the second scene (the arrival dialogue): the hold path is part of what is proved
        if (!skippedOne && b.id === 'b04-arrival' && v.active) { skippedOne = true; btn('A', true); after(60, () => btn('A', false)); }
        else if (v.choices && !choiceMoved) { choiceMoved = true; dpad('down', true); after(2, () => dpad('down', false)); sceneTapAt = tick + 20; }
        else if (v.active && v.shown >= v.text.length && tick >= sceneTapAt) { tap('A'); sceneTapAt = tick + 40; }
        tick++;
        return;
      }
      if (runner.chapterId === CH2.chapterId) { ch2(b, bt, t); tick++; return; }   // lane/story-ch2
      if (runner.chapterId !== 'ch01') { generic(b, bt, t); tick++; return; }   // quality pass 24: Chapter 3's scaffold, the side stories
      const p = P();
      switch (b.kind) {
        case 'objective': {
          if (b.goal.type === 'gate') { doing = 'to the gate'; towards(-22, 4); break; }
          if (b.id === 'b05-rail') {
            doing = 'rail run';
            if (state() === 'grind') { stick(0, 1); break; }
            stick(Math.max(-1, Math.min(1, -p.pos.x * 0.8)), 1);
            if (state() === 'ground' && p.pos.z > -550.5 && p.pos.z < -547 && bt - retry > 1) { retry = bt; btn('A', true); after(20, () => btn('A', false)); }
            break;
          }
          if (b.id === 'b06-wall') {
            doing = `wall run (${state()})`;
            const W = W1_WALL;
            if (state() === 'wallrun') {
              stick(0.3, 1);
              const ms = host.movement.inspect(host.playerId);
              void ms;
              if (p.stateSec > 0.8) tap('A');    // the kick, at the run's end
              break;
            }
            if (state() === 'air') {
              stick(0, 1);
              if (W.x0 - p.pos.x < 1.6 && p.pos.z < -400 && p.vel.y > -2) tap('A');
              else if (p.pos.z > -412 && p.pos.z < -404 && p.vel.y < 0 && bt - retry > 0.5) { retry = bt; tap('B'); }   // the air dash home
              break;
            }
            if (p.pos.z < -428) stick(Math.max(-1, Math.min(1, (3.6 - p.pos.x) * 0.6)), 1);
            else { stick(0.8, 1); if (W.x0 - p.pos.x < 3.2 && p.pos.z > -426 && bt - retry > 0.6) { retry = bt; btn('A', true); after(10, () => btn('A', false)); } }
            break;
          }
          if (b.id === 'b07-chain') {
            doing = `chain (${state()})`;
            if (state() === 'ground') {
              stick(Math.max(-1, Math.min(1, -p.pos.x * 0.8)), 1);
              if (p.pos.z > -376 && p.pos.z < -371 && bt - retry > 0.8) { retry = bt; btn('A', true); after(12, () => btn('A', false)); }
            } else {
              stick(0, 1);
              // press again on the way down: home onto the next wisp; after the last, the air dash
              if (p.vel.y < 1 && bt - retry > 0.25) { retry = bt; tap('A'); }
            }
            break;
          }
          doing = 'walk'; towards(0, (session.runtime.spawnPos('w1', (b.goal as { spawnId: string }).spawnId)?.z) ?? p.pos.z + 10);
          break;
        }
        case 'fight': case 'boss': doing = `fight ${b.id}`; fight(t); break;
        case 'travel': {
          if (b.via === 'gate') break;
          doing = `fly home (${state()})`;
          const dz = -22 - p.pos.z;
          if (state() === 'flight') {
            send({ t: 'stick', side: 'L', x: Math.max(-1, Math.min(1, -p.pos.x * 0.2)), y: dz > 6 ? -1 : 0 });
            // climb a little over the void, then let down over the landing (L1 descends in flight)
            if (dz > 30 && p.pos.y < 6) btn('A', true); else btn('A', false);
            if (dz <= 14) btn('L1', true);
          } else if (p.fusion.active) {
            btn('L1', false);
            stick(0, 0);
            // take off: jump, then jump again in the air
            if ((state() === 'ground') && bt - retry > 1) { retry = bt; tap('A', 3); after(10, () => tap('A', 3)); }
          } else stick(0, 0);
          break;
        }
        default: stick(0, 0);
      }
      tick++;
    },
  };
  return driver;
}

export interface PlaythroughResult {
  session: StorySession;
  ticks: number;
  /** Sim seconds the host stepped, and story seconds (ticks / 60, scenes included). */
  simSec: number;
  storySec: number;
  /** Beat id → story second it started. */
  beats: Record<string, number>;
  nonFinite: string[];
  maxBodies: number;
  tickMs: number[];
  /** Flight state seen before the boss fell (must stay false). */
  flewBeforeBoss: boolean;
  /** Was a fusion granted flight before flightUnlocked (must stay false). */
  flightGrantedEarly: boolean;
  saves: { reason: string; save: AdventureSave }[];
}

export interface PlaythroughOptions extends Partial<StorySessionOptions> {
  pick?: PartnerPick;
  /** The longest the run may take, in story seconds (it stops when the chapter is done and the party is home). */
  maxSec?: number;
  /** Play on through every chapter the index lists: at a chapter's end the session goes on to the next (session.advance), as the page does. */
  through?: boolean;
  now?: () => number;
  beforeRun?: (s: StorySession) => void;
  afterTick?: (s: StorySession, tick: number) => void;
}

/** Play Chapter 1 from a first-run save to the end, headless. */
export function runPlaythrough(o: PlaythroughOptions = {}): PlaythroughResult {
  const saves: PlaythroughResult['saves'] = [];
  const beats: Record<string, number> = {};
  let ticks = 0;
  const session = new StorySession({
    ...o,
    save: o.save ?? playthroughSave(o.pick),
    seed: o.seed ?? 7,
    onSave: (save, reason) => { saves.push({ reason, save }); o.onSave?.(save, reason); },
    onEvent: (e) => { if (e.kind === 'beat') beats[e.beatId] = ticks / 60; o.onEvent?.(e); },
  });
  const mapper = createInputMapper();
  session.host.setInputSource(session.host.playerId, (out) => mapper.fill(out, { camYaw: 0, state: session.host.player.state }));
  const driver = createPlaythroughDriver(session, mapper);
  session.start();
  o.beforeRun?.(session);
  const max = Math.round((o.maxSec ?? 900) * 60);
  const nonFinite: string[] = [];
  const tickMs: number[] = [];
  let maxBodies = 0, flewBeforeBoss = false, flightGrantedEarly = false;
  let homeAt = -1;
  for (; ticks < max; ticks++) {
    driver.step();
    const t0 = o.now?.();
    session.tick();
    if (t0 !== undefined && !session.paused) tickMs.push(o.now!() - t0);
    const h = session.host, p = h.player;
    for (const a of h.world.actors.values()) {
      if (![a.pos.x, a.pos.y, a.pos.z, a.vel.x, a.vel.y, a.vel.z, a.facingYaw].every(Number.isFinite)) nonFinite.push(`${a.id}@${h.tSec.toFixed(2)}`);
    }
    maxBodies = Math.max(maxBodies, h.world.actors.size);
    const bossDown = h.save.story.clearedBosses.includes('boss.ch1');
    if (!bossDown && p.state === 'flight') flewBeforeBoss = true;
    if (p.fusion.grantsFlight && h.save.story.flags.flightUnlocked !== true) flightGrantedEarly = true;
    o.afterTick?.(session, ticks);
    if (o.through && session.runner.done && session.advance() === 'chapter') continue;
    if (session.runner.done && homeAt < 0) homeAt = ticks;
    if (homeAt >= 0 && ticks - homeAt > 60) { ticks++; break; }
  }
  return {
    session, ticks, simSec: session.host.tSec, storySec: ticks / 60, beats, nonFinite, maxBodies, tickMs,
    flewBeforeBoss, flightGrantedEarly, saves,
  };
}
