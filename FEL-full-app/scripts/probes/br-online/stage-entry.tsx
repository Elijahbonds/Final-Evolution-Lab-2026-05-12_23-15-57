// lane/br-online RIG ENTRY: the real /play/adventure-br stage (its page's React, HUD, lobby and end screen), bundled by ./build.mjs with esbuild:
// no Next server, no database. The query is the page's own (?net=…&peer=…&party=1&n=2). ?view=party draws the party's Start together card.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { AdventureBRStage } from '@/app/play/adventure-br/stage';
import { StartSection } from '@/components/party/social/party-start';
import { EMPTY_PARTY, type PartyState } from '@/lib/party/social/state';
import { currentBrLink } from '@/lib/net/br/current';
import { rememberPlayerName } from '@/lib/party/playerName';
import { setAgentRunHooksAllowed } from '@/lib/agentRunHooks';

setAgentRunHooksAllowed(true);
const q = new URLSearchParams(window.location.search);
if (q.get('name')) rememberPlayerName(q.get('name')!);
(window as unknown as Record<string, unknown>).__br = () => {
  const l = currentBrLink();
  if (!l) return null;
  const o = l.online, m = o.match;
  return {
    self: o.selfId, state: l.state(), phase: o.phase, running: o.running, runner: o.runner, ep: o.ep, t: +m.tSec.toFixed(1), alive: m.alive, stats: { ...o.stats }, rtt: l.rttMs(),
    me: o.me ? { status: m.fighter(o.me)!.status, place: m.fighter(o.me)!.place } : null, errors: m.errors.length,
    result: o.phase === 'over' ? JSON.stringify([m.winnerTeam, m.fighters.map((f) => [f.status, f.place, f.outAtSec === null ? null : Math.round(f.outAtSec * 100), f.kos])]) : null,
  };
};
// rig only, on the page that runs the match: two people side by side (so a name can be photographed), and one person out (so watching can)
(window as unknown as Record<string, unknown>).__near = (a: string, b: string, yaw?: number) => {
  const m = currentBrLink()?.online.match, x = m?.world.actors.get(a), y = m?.world.actors.get(b);
  if (!m || !x || !y) return false;
  for (const k of [x, y]) k.stats.hp.cur = k.stats.hp.max;
  const f = yaw ?? y.facingYaw;
  x.pos.x = y.pos.x + Math.sin(f) * 5; x.pos.z = y.pos.z + Math.cos(f) * 5; x.pos.y = y.pos.y + 0.5; m.movement.reset(x.id); return true;
};
/** Which way this page's camera looks. */
(window as unknown as Record<string, unknown>).__camYaw = () => { const d = (window as any).__FEL_DEV__.scene.activeCamera.getForwardRay().direction; return Math.atan2(d.x, d.z); };
(window as unknown as Record<string, unknown>).__out = (a: string) => { const x = currentBrLink()?.online.match.world.actors.get(a); if (x) x.stats.hp.cur = 0; return !!x; };
function Party() {
  const members = ['ANA', 'BO', 'CY'].map((name, i) => ({ peer: `p${i}`, name, pub: `p${i}`, connected: true, adult: true } as never));
  const s = (features: string[]): PartyState => ({ ...EMPTY_PARTY, status: 'live', code: 'FEL234', you: 'p0', host: 'p0', features, members });
  return <div className="mx-auto max-w-md space-y-4 p-4 text-white"><StartSection s={s(['party1', 'party2', 'bracket1', 'br1'])} /><StartSection s={s(['party1', 'party2', 'bracket1'])} /></div>;
}
createRoot(document.getElementById('root')!).render(q.get('view') === 'party' ? <Party /> : <AdventureBRStage signedIn={false} />);
