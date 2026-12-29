// swap-in: ../grade-rig/sweep-entry.mjs's page (the REAL mode through runMode) for a chosen player: ?who=<name in ../hero-closet/players.mts> answers the
// two reads the spawn makes (the closet, the body) here, so ../_perf-sweep.mts and ../one-look/shots.mts measure and picture that player's body. No ?who=: a guest,
// as the sweep's own page. ?feel=<json> as there. Read-only: nothing here ships.
import { answers, PLAYERS } from '../hero-closet/players.mts';
import { setAgentRunHooksAllowed } from '@/lib/agentRunHooks';
import { runMode, InputBus } from '@/lib/babylon';
import { MODES } from '@/lib/babylon/modes/registry';
import { readCourtLocation } from '@/lib/babylon/nexus/courtLocations';
import { ABSORB_BOTTOM_T, buildDunkLandAbsorb, buildDunkLandAbsorbDeep, DEEP_BOTTOM_T, LAND_ABSORB_SEC } from '@/lib/babylon/anim/authored/dunkLandAbsorb';
import { mountCleanRigging } from '@/lib/babylon/core/cleanRigging';
import { mountStylizedShading, STYLIZED_SHADING_PROFILES } from '@/lib/babylon/core/stylizedShading';
import { linearOf, skinAlbedo, skinContrast } from '@/lib/babylon/core/heroOnePaint';
import { lightThroughSkin } from '@/lib/babylon/core/skinThrough';
import { skinOwn } from '@/lib/babylon/core/skinTrue';
import { syncHair } from '@/lib/babylon/creator/hair/renderHair';
import { resolveHair } from '@/lib/creator/look/hair';
import { applySkinMap, cachedIdentity } from '@/lib/babylon/core/playerIdentity';
import { Color3 } from '@babylonjs/core';
import { setFeelUser, setFeelSession, setFeelOverride } from '@/lib/feel-panel/feel';

const W = window as unknown as Record<string, any>, q = new URLSearchParams(window.location.search), who = PLAYERS[q.get('who') ?? 'guest'], said = answers(who);
W.__land = { set: setFeelOverride, skinMap: applySkinMap, hair: (root: any, skeleton: any, hex: string) => { const id = cachedIdentity(); syncHair({ root, skeleton }, resolveHair({ ...(id?.face ?? {}), skinTone: hex }, id?.creator ?? null)); }, through: lightThroughSkin, Color3, linearOf, skinAlbedo, skinContrast, skinOwn, build: buildDunkLandAbsorb, at: ABSORB_BOTTOM_T / LAND_ABSORB_SEC, deep: buildDunkLandAbsorbDeep, deepAt: DEEP_BOTTOM_T / LAND_ABSORB_SEC, clean: mountCleanRigging, shade: mountStylizedShading, shades: STYLIZED_SHADING_PROFILES, feel: setFeelOverride };   // (lane/art-on: a landing put on the player, shots.mts TRY)
W.__hudNow = {}; setAgentRunHooksAllowed(true);
const real = window.fetch.bind(window), json = (v: unknown, status = 200): Response => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json' } });
window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (/\/api\/v1\/closet/.test(url)) return Promise.resolve(said.closet ? json(said.closet) : json({ error: 'x' }, 401));
  if (/\/api\/v1\/hero-body/.test(url)) return Promise.resolve(json(said.body));
  return real(input, init);
};
void (async () => {
  if (q.get('feel')) { const o = JSON.parse(q.get('feel')!) as Record<string, number>; setFeelUser(true); setFeelSession(null); for (const [k, v] of Object.entries(o)) setFeelOverride(k, Number(v)); W.__feel = o; }
  const def = MODES[q.get('mode') ?? 'onevone']; if (!def) { W.__err = 'no mode'; return; }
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
