/**
 * QUALITY PASS 17 (advWin.hud, ships 0): what the fight HUD is told about posture, auras, the ring edge and the result line.
 * One read of the sim that never writes it. Every part is published only while its own switch is on too, so at 0 this is `{}`
 * and the HUD object is the one it was. The markup is components/adventure/FightHud.tsx `WinExtras`; the rules are
 * combat/winConditions.ts. Pure: no Babylon, no clock.
 */
import type { ActorId, AdventureActor } from '../contracts';
import { fightStateOf } from './fightState';
import {
  RESULT_SHOW_SEC, SHIELD_PIP, SHIELD_PIPS_MAX, hasPosture, posture01, postureOn, resultLine, ringEdgeOf, ringOutOn, shieldOn, winBossesOnly, winHudOn, winResultOn, winStateFor,
  type FightResult,
} from './winConditions';

export interface WinHudInput {
  player: AdventureActor;
  actors: ReadonlyMap<ActorId, AdventureActor>;
  /** A foe's shown name (a boss's; null = the line says FOE). */
  nameOf: (id: ActorId) => string | null;
}

export interface WinHud {
  /** The player's posture, and the target's, in hundredths; `*Open` while a broken one is open. */
  posture?: number | null;
  postureOpen?: boolean;
  foePosture?: number | null;
  foeOpen?: boolean;
  /** The target's aura in pips (null: it has none). */
  foeAura?: number | null;
  foeAuraMax?: number | null;
  /** 0 nothing, 1 the player is near the ring's edge or sliding to it, 2 teetering on it. */
  ringEdge?: 0 | 1 | 2;
  winLine?: string | null;
}

/** Whom the HUD reads: the locked foe while it stands, else the boss in the fight, else nobody. */
function targetOf(o: WinHudInput): AdventureActor | null {
  const locked = o.player.lock ? o.actors.get(o.player.lock.actorId) : undefined;
  if (locked && locked.stats.hp.cur > 0) return locked;
  for (const a of o.actors.values()) if (a.kind === 'boss' && a.stats.hp.cur > 0) return a;
  return null;
}

const pips = (aura: number): number => Math.min(SHIELD_PIPS_MAX, Math.ceil(aura / SHIELD_PIP));

/** Is a boss the data names in the world and standing? */
function meteredBossIn(o: WinHudInput): boolean {
  for (const a of o.actors.values()) if (a.kind === 'boss' && a.stats.hp.cur > 0 && fightStateOf(a).winFoe) return true;
  return false;
}

/** The win-condition keys for the HUD this frame; `{}` while advWin.hud is 0. */
export function combatHud(o: WinHudInput): WinHud {
  if (!winHudOn()) return {};
  const out: WinHud = {};
  const foe = targetOf(o), fs = foe ? fightStateOf(foe) : null;
  if (postureOn() && (!winBossesOnly() || meteredBossIn(o))) {   // advWin.bossesOnly: no posture row in the hub or against a crowd
    const mine = fightStateOf(o.player), has = !!foe && !!fs && hasPosture(foe, fs);
    out.posture = Math.round(posture01(mine) * 100);
    out.postureOpen = mine.postureOpenSec > 0;
    out.foePosture = has ? Math.round(posture01(fs) * 100) : null;
    out.foeOpen = has && fs.postureOpenSec > 0;
  } else if (postureOn()) { out.posture = null; out.postureOpen = false; out.foePosture = null; out.foeOpen = false; }   // said, not left out: the page keeps a key it does not hear about
  if (shieldOn()) {
    const max = fs?.shieldMax ?? 0;
    out.foeAura = max > 0 ? pips(fs!.shield) : null;
    out.foeAuraMax = max > 0 ? pips(max) : null;
  }
  const win = winStateFor(o.actors);
  if (ringOutOn()) {
    let edge: 0 | 1 | 2 = 0;
    for (const ring of win?.rings ?? []) edge = Math.max(edge, ringEdgeOf(ring, o.player, fightStateOf(o.player))) as 0 | 1 | 2;
    out.ringEdge = edge;
  }
  if (winResultOn()) {
    const r: FightResult | null = win?.last ?? null;
    out.winLine = r && win!.nowSec - r.at < RESULT_SHOW_SEC ? resultLine(r, o.nameOf(r.id)) : null;
  }
  return out;
}
