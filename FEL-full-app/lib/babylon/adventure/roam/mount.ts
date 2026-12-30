/**
 * QUALITY PASS 18: roaming and the challenges, mounted on an AdventureHost. `mountRoam` returns NULL, having built and
 * touched nothing, unless `advRoam.encounters` or `advRoam.challenges` is on when the place loads (both ship 0; turning one
 * on needs a reload). Mounted, it adds ONE listener to the host's events stage and ONE to the bus's damage event, and it
 * writes nothing on a body: a foe comes and goes through `host.spawnMonster` / `host.despawn`, its mind is the combat
 * system's own (registered with the foe's def to rouse it, and with the same def at notice range 0 to calm it), and a calm
 * foe's stick is a MoveInput this file owns. Pure: no Babylon (roam/view.ts draws; roam/modeMount.ts joins the two).
 *
 * THE STORY. Roaming and the challenges stand aside for the story: while a chapter is running (`blocked`), every group is
 * taken out of the world and none turns up, and a running challenge stops with no result. They live between chapters.
 */

import { neutralInput, type AdventureActor, type MoveInput } from '../contracts';
import type { AdventureHost } from '../host/AdventureHost';
import { MONSTERS, type MonsterDef } from '../combat/monsters/defs';
import { keepAura } from './auraKeep';
import { challengesOf, zonesOf, type RoamZone } from './data';
import { registeredRoamZones } from '../worlds/registry';   // wave 8: pass 26's hook (worlds.proving 0 = lists nothing)
import { ChallengeRunner, type ChallengePort, type ChallengeView } from './challengeRunner';
import { RoamDirector, type RoamEvent } from './director';
import { dayOf, deviceStorage, ledgerStore, type RoamStorage } from './ledger';
import type { SafeSpot } from './place';
import { roamChallengesOn, roamEncountersOn } from './switches';
import { roamUi, type RoamHud } from './uiBridge';

export interface RoamMountOptions {
  /** The worlds this host holds ('sandbox', or the story map's world ids). */
  worldIds: readonly string[];
  safe: readonly SafeSpot[];
  phone: boolean;
  /** True while the story owns the world (a chapter is running). */
  blocked?: () => boolean;
  /** The day ledger's storage (default: this device's; null = this visit only). */
  storage?: RoamStorage | null;
  /** The player's day (default: today, local time). */
  day?: () => number;
  /** Publish the HUD line (default true; a headless test turns it off or reads `hud()`). */
  publish?: boolean;
}

export interface RoamHandle {
  director: RoamDirector;
  runner: ChallengeRunner;
  /** What the view draws: the circles, the ring, the cart. */
  view(): ChallengeView;
  /** The HUD's line now. */
  hud(): RoamHud;
  /** Every event so far, newest last (capped), for the tests and the probe. */
  log: string[];
  dispose(): void;
}

interface Foe { def: MonsterDef; calmDef: MonsterDef; stick: MoveInput }

const NOTE_SEC = 4;
const NONE: RoamHud = { line: null, sub: null, bar01: null, tone: 'info' };
const up = (a: AdventureActor | null | undefined): boolean => !!a && a.stats.hp.cur > 0 && a.state !== 'ko';

/**
 * Wave 8 (pass 26's hook, docs/WORLDS-AND-PLANETS.md §3.4): the zones roaming may use in these worlds. This file's own list
 * (roam/data.ts), then the zones of every REGISTERED world that is on the map (worlds/registry.ts: a world is listed only when
 * its own switch is on and it passes the lint). With `worlds.proving` 0 (as shipped) the registry answers nothing and this is
 * `zonesOf(worldIds)`, entry for entry. A world the map does not hold is never asked.
 */
export function roamZonesFor(worldIds: readonly string[]): RoamZone[] {
  const mine = zonesOf(worldIds), theirs = registeredRoamZones(worldIds);
  return theirs.length ? [...mine, ...theirs] : mine;
}

export function mountRoam(host: AdventureHost, o: RoamMountOptions): RoamHandle | null {
  if (!roamEncountersOn() && !roamChallengesOn()) return null;
  const foes = new Map<string, Foe>();
  const log: string[] = [];
  let note: { line: string; sub: string | null; tone: RoamHud['tone']; until: number } | null = null;
  const say = (line: string, sub: string | null, tone: RoamHud['tone']): void => { note = { line, sub, tone, until: host.tSec + NOTE_SEC }; };

  const port: ChallengePort = {
    tSec: () => host.tSec,
    playerPos: () => host.player.pos,
    playerUp: () => up(host.player),
    playerLevel: () => host.player.stats.level,
    camYaw: () => host.inputs.get(host.playerId)?.camYaw ?? 0,
    bodies: () => host.world.actors.size,
    groundY: (x, z) => host.world.groundY(x, z),
    clear: (a, b) => host.world.clear(a, b),
    body: (id) => host.world.actors.get(id) ?? null,
    spawn(id, kind, element, pos, so) {
      if (host.world.actors.has(id)) return false;
      const base = MONSTERS[kind];
      const def: MonsterDef = { ...base, element: element ?? base.element, hp: Math.round(base.hp * Math.max(1, so.hpMult)) };
      const calmDef: MonsterDef = { ...def, aggroM: 0 };
      const at = def.hoverM > 0 ? { x: pos.x, y: pos.y + def.hoverM, z: pos.z } : pos;
      host.spawnMonster(calmDef, id, at, { fly: def.hoverM > 0 });
      const stick = neutralInput();
      foes.set(id, { def, calmDef, stick });
      host.inputs.set(id, stick);
      return true;
    },
    despawn(id) { foes.delete(id); host.despawn(id); },
    rouse(id) { remind(id, false); },
    calm(id) { remind(id, true); },
    walk(id, x, z) { const f = foes.get(id); if (f) { f.stick.move.x = x; f.stick.move.y = z; f.stick.camYaw = 0; } },
    grantXp(amount) { if (amount > 0) host.bus.emit('xp', { actorId: host.playerId, amount, source: 'combat' }); },
    playerId: () => host.playerId,
    second() {
      const q = host.partnerActor;
      return q && !q.fusion.active ? { pos: q.pos, up: up(q), element: host.partnerDefNow()?.element ?? null, id: q.id } : null;
    },
    partnerElement: () => host.partnerDefNow()?.element ?? null,
  };
  /** A foe's mind: the combat system's own brain, made again with the foe's def (roused) or with it noticing nobody (calm). */
  function remind(id: string, calm: boolean): void {
    const f = foes.get(id), a = host.world.actors.get(id);
    if (!f || !a) return;
    // quality wave 6 (advWin.shield, 0 = as before): registering gives a foe its whole aura again, so a brute or a caster that
    // calmed and was roused came back with a full one. The aura it had is read before and put back after.
    const aura = keepAura(a);
    host.combat.unregister(id);
    host.combat.registerMonster(a, calm ? f.calmDef : f.def);
    aura?.();
    f.stick.move.x = 0; f.stick.move.y = 0;
    const ai = host.combat.aiInputs.get(id);
    host.inputs.set(id, calm || !ai ? f.stick : ai);
  }

  const ledger = ledgerStore(o.storage === undefined ? deviceStorage() : o.storage);
  const day = o.day ?? (() => dayOf(new Date()));
  let runner: ChallengeRunner | null = null;
  const onRoam = (e: RoamEvent): void => {
    log.push(`${e.kind}:${e.group.def.id}${e.kind === 'gone' ? `:${e.why}` : ''}`);
    if (log.length > 200) log.shift();
    runner?.noteRoam(e);
    if (e.group.challenge) return;
    const L = e.group.def.label.toUpperCase();
    if (e.kind === 'tell') say(`${L} HAVE NOTICED YOU`, 'Stand ready, or walk away.', 'warn');
    else if (e.kind === 'steppedBack') say('THE GROUP RESTS AGAIN', null, 'info');
    else if (e.kind === 'calmed') say('YOU WALKED AWAY · THE GROUP HAS CALMED', null, 'info');
    else if (e.kind === 'restored') say(e.xp > 0 ? `GROUP RESTORED · +${e.xp} XP` : 'GROUP RESTORED', null, 'good');
  };
  const director = new RoamDirector({
    port, worldKey: o.worldIds.join('+'), zones: roamZonesFor(o.worldIds), safe: o.safe, ledger, day, phone: o.phone,
    players: () => (port.second() ? 2 : 1), blocked: o.blocked, emit: onRoam,
  });
  runner = new ChallengeRunner({
    port, director, defs: challengesOf(o.worldIds), ledger, day, blocked: o.blocked,
    emit: (e) => { log.push(`challenge:${e.kind}:${e.def.id}${e.kind === 'ended' ? `:${e.ok ? 'clear' : e.fail}` : ''}`); if (log.length > 200) log.shift(); },
  });
  const run = runner;

  const hud = (): RoamHud => {
    const c = run.hud();
    if (c) return c;
    const g = director.groups().find((x) => !x.challenge && x.state === 'roused');
    if (g) {
      const left = g.members.filter((m) => !m.down && !m.gone).length;
      return { line: `RESTORE THE GROUP · ${left} TO CALM`, sub: 'Walk away and they let you go.', bar01: 1 - left / g.members.length, tone: 'warn' };
    }
    return note && host.tSec < note.until ? { line: note.line, sub: note.sub, bar01: null, tone: note.tone } : NONE;
  };

  let n = 0, last = '';
  const offTick = host.onTick(() => {
    director.tick();
    run.tick();
    if (o.publish === false || ++n % 15 !== 0) return;
    const h = hud(), key = `${h.line}|${h.sub}|${h.bar01 === null ? '' : h.bar01.toFixed(2)}|${h.tone}`;
    if (key !== last) { last = key; roamUi.set(h); }
  });
  const offDamage = host.bus.on('damage', (e) => {
    if (!foes.has(e.targetId) && e.targetId !== host.playerId) return;
    const clean = (e.outcome === 'hit' || e.outcome === 'guardBreak') && e.amount > 0;
    const party = e.sourceId === host.playerId || (host.partnerId !== null && e.sourceId === host.partnerId);
    if (clean && party && foes.has(e.targetId)) director.noteDamage(e.targetId);
    run.noteDamage({ sourceId: e.sourceId, targetId: e.targetId, amount: e.amount, clean, element: e.element });
  });

  return {
    director, runner: run, view: () => run.view(), hud, log,
    dispose() {
      offTick(); offDamage();
      run.dispose(); director.dispose();
      if (o.publish !== false) roamUi.set(NONE);
    },
  };
}
