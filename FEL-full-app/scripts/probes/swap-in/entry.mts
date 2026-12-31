// swap-in: ../grade-rig/sweep-entry.mjs's page (the REAL mode through runMode) for a chosen player: ?who=<name in ../hero-closet/players.mts> answers the
// two reads the spawn makes (the closet, the body) here, so ../_perf-sweep.mts and ../one-look/shots.mts measure and picture that player's body. No ?who=: a guest,
// as the sweep's own page. ?who=rival-<name>: the usual player against that one opponent, and the probes' close-ups look at the opponent (lane/rivals-one).
// ?feel=<json> as there. Read-only: nothing here ships.
import { answers, PLAYERS } from '../hero-closet/players.mts';
import { setAgentRunHooksAllowed } from '@/lib/agentRunHooks';
import { runMode, InputBus } from '@/lib/babylon';
import { MODES } from '@/lib/babylon/modes/registry';
import { readCourtLocation } from '@/lib/babylon/nexus/courtLocations';
import { DEFAULT_HERO_URL, MODE_CAST } from '@/lib/babylon/core/athleteRoster';
import { ABSORB_BOTTOM_T, buildDunkLandAbsorb, buildDunkLandAbsorbDeep, DEEP_BOTTOM_T, LAND_ABSORB_SEC } from '@/lib/babylon/anim/authored/dunkLandAbsorb';
import { mountCleanRigging } from '@/lib/babylon/core/cleanRigging';
import { mountStylizedShading, STYLIZED_SHADING_PROFILES } from '@/lib/babylon/core/stylizedShading';
import { linearOf, skinAlbedo, skinContrast } from '@/lib/babylon/core/heroOnePaint';
import { lightThroughSkin } from '@/lib/babylon/core/skinThrough';
import { skinOwn, skinOwnFinished } from '@/lib/babylon/core/skinTrue';
import { otherSkin } from '@/lib/babylon/core/skinOthers';
import { CharacterLibrary } from '@/lib/babylon/core/CharacterLibrary';
import { CharacterPipeline } from '@/lib/babylon/core/characterPipeline';
import { DUNK_RIVALS } from '@/lib/babylon/core/DunkRivals';
import { drainLook } from '@/lib/babylon/core/mirrorLook';
import { mountTrainerView } from '@/lib/babylon/adventure/story/trainerView';
import { syncHair } from '@/lib/babylon/creator/hair/renderHair';
import { resolveHair } from '@/lib/creator/look/hair';
import { applySkinMap, cachedIdentity } from '@/lib/babylon/core/playerIdentity';
import { Color3 } from '@babylonjs/core';
import { setFeelUser, setFeelSession, setFeelOverride } from '@/lib/feel-panel/feel';

import { loadStorySave, partnerFromPick, storeStorySave } from '@/lib/babylon/adventure/story/party';

const W = window as unknown as Record<string, any>, q = new URLSearchParams(window.location.search), asked = q.get('who') ?? 'guest', rival = /^rival-([a-z]+)$/.exec(asked)?.[1], who = PLAYERS[rival ? 'fresh' : asked], said = answers(who);
W.__land = { set: setFeelOverride, otherSkin, HERO: DEFAULT_HERO_URL, spawn: CharacterLibrary.spawn.bind(CharacterLibrary), drain: drainLook, trainer: mountTrainerView, skinMap: applySkinMap, hair: (root: any, skeleton: any, hex: string) => { const id = cachedIdentity(); syncHair({ root, skeleton }, resolveHair({ ...(id?.face ?? {}), skinTone: hex }, id?.creator ?? null)); }, through: lightThroughSkin, Color3, linearOf, skinAlbedo, skinContrast, skinOwn, skinOwnFinished, build: buildDunkLandAbsorb, at: ABSORB_BOTTOM_T / LAND_ABSORB_SEC, deep: buildDunkLandAbsorbDeep, deepAt: DEEP_BOTTOM_T / LAND_ABSORB_SEC, clean: mountCleanRigging, shade: mountStylizedShading, shades: STYLIZED_SHADING_PROFILES, feel: setFeelOverride };   // (lane/art-on: a landing put on the player, shots.mts TRY)
W.__hudNow = {}; setAgentRunHooksAllowed(true);
// WHO IS IN THE PICTURE: the game falls back to today's body without a word on the screen, so a picture asked with a finished body on reads the file off
// the body it looks at, and shots.mts saves nothing when it is not that one (a round of six once showed today's people in both rows).
const away: string[] = [], asks = (k: string): number => Number((W.__feel as Record<string, number> | undefined)?.[k] ?? 0);
for (const k of ['warn', 'error'] as const) { const own = console[k].bind(console); console[k] = (...a: unknown[]) => { own(...a); const l = a.join(' '); if (/FEL-HERO\] today's body|FEL-CHAR\].*unavailable/.test(l)) { away.push(l); console.log(`[FEL-ONE] ${l}`); } }; }
W.__inPicture = (): { file: string; wrong: string | null } => {
  let n = W.__FEL_DEV__?.hero?.() as { parent: unknown; metadata?: { felBodyFile?: string } } | null; while (n && !n.metadata?.felBodyFile && n.parent) n = n.parent as typeof n;
  const file = n?.metadata?.felBodyFile ?? 'today', want = rival ? (asks('art.rivalsOne') >= 0.5 ? new RegExp(`/rivals-one/${rival}/`) : null) : asks('art.heroOne') >= 2 ? /\/players\/(hero|cast|owner)-one\// : null;
  return { file, wrong: want && !want.test(file) ? `the body in the picture is ${file}` : want && away.length ? `somebody was turned away: ${away[0]}` : null };
};
const real = window.fetch.bind(window), json = (v: unknown, status = 200): Response => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json' } });
window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (/\/api\/v1\/closet/.test(url)) return Promise.resolve(said.closet ? json(said.closet) : json({ error: 'x' }, 401));
  if (/\/api\/v1\/hero-body/.test(url)) return Promise.resolve(json(said.body));
  return real(input, init);
};
void (async () => {
  if (q.get('feel')) { const o = JSON.parse(q.get('feel')!) as Record<string, number>; setFeelUser(true); setFeelSession(null); for (const [k, v] of Object.entries(o)) setFeelOverride(k, Number(v)); W.__feel = o; }
  if (q.get('partner')) {   // the story (&face=story) with a partner who is a person: its element
    const partner = partnerFromPick({ kind: 'character', creatorSlotId: 'slot-0', element: q.get('partner') as 'fire' });
    if (partner) storeStorySave({ ...loadStorySave(Date.now()).save, partner }, { now: Date.now(), who: { signedIn: false } }); else W.__err = 'no partner';
  }
  const def = MODES[q.get('mode') ?? 'onevone']; if (!def) { W.__err = 'no mode'; return; }
  if (rival) {      // the mode's cast is that one person, on this page only; and the dev hook's "hero" is the opponent once he stands there
    (MODE_CAST as Record<string, readonly string[]>)[q.get('mode') ?? 'onevone'] = [rival]; type Node = { parent: Node | null; metadata?: unknown };
    const t = setInterval(() => { const dev = W.__FEL_DEV__; if (W.__phase !== 'playing' || !dev?.hero) return; const mine = dev.hero() as Node | null, under = (n: Node | null): boolean => { for (; n; n = n.parent) if (n === mine) return true; return false; };
      const other = (dev.scene.meshes as (Node & { skeleton?: unknown; isEnabled(): boolean })[]).find((m) => m.skeleton && m.isEnabled() && !under(m)); if (!other) return; let top: Node = other; while (top.parent) top = top.parent; clearInterval(t); dev.hero = () => top; }, 100);
  }
  if (q.get('foe')) try { window.localStorage.setItem('fel.dunk.lastRival', DUNK_RIVALS[(DUNK_RIVALS.findIndex((r) => r.id === q.get('foe')) + DUNK_RIVALS.length - 1) % DUNK_RIVALS.length].id); } catch { /* the first one, then */ }   // &foe=ty: the Dunk Contest's opponent
  if (q.get('npc') === 'before') { const now = CharacterPipeline.spawnNpc; CharacterPipeline.spawnNpc = (s, u, o = {}) => (/\/rivals\//.test(u) && !o.tint ? CharacterLibrary.spawn(s, u, o) : now(s, u, o)); }   // as it was before lane/rivals-own-look
  const bus = new InputBus(); W.__bus = bus;
  try {
    W.__stop = await runMode(def, {
      canvas: document.getElementById('c') as HTMLCanvasElement, location: readCourtLocation(), input: bus, guest: !!who.guest,
      onPhase: (p: string, d?: unknown) => {
        W.__phase = p; (W.__marks ||= []).push([p, performance.now()]); if (p === 'error') W.__err = String(d);
        if (p === 'ready') setTimeout(() => { bus.emit({ t: 'button', btn: 'START', pressed: true }); bus.emit({ t: 'button', btn: 'START', pressed: false }); }, 60);
      },
      onHud: (u: object) => { Object.assign(W.__hudNow, u); }, resultSink: async () => {},
    } as Parameters<typeof runMode>[1]);
  } catch (e) { W.__err = String((e as Error)?.message ?? e); }
})();
