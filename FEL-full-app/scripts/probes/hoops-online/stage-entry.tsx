// lane/hoops-online RIG ENTRY: the real 1v1 / 3v3 STAGES (the React host with its HUD, the start card, Side by Side's join card and
// end card), the Last Form Standing screen and the party's bracket card, bundled by ./build.mjs with esbuild — no Next server, no
// database. ?view=onevone | threevthree | lastform | partycup, plus each page's own query (?sbs=1, ?net=…&peer=…, ?tier=…).
import React from 'react';
import { createRoot } from 'react-dom/client';
import BasketballBabylon from '@/components/games/basketball-babylon';
import ThreeVThreeBabylon from '@/components/games/three-v-three-babylon';
import { LastFormStanding } from '@/app/play/last-form/_components/last-form';
import { CupSection } from '@/components/party/social/party-start';
import { EMPTY_PARTY, type PartyState } from '@/lib/party/social/state';
import { partyCup } from '@/lib/party/social/cup';
import { record, simulateBots, seeded } from '@/lib/hoops/lastForm';
import { setAgentRunHooksAllowed } from '@/lib/agentRunHooks';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';

const W = window as unknown as Record<string, unknown>;
W.__ends = [];
setAgentRunHooksAllowed(true);
const q = new URLSearchParams(window.location.search);
const view = q.get('view') ?? 'onevone';
// ?feel=<json {knob id: value}>: the rig plays on those feel values (the hoops-gap rig's seam; a real online run never can — the
// session gate holds overrides off there)
if (q.get('feel')) { try { const o = JSON.parse(q.get('feel')!); setFeelUser(true); setFeelSession(null); for (const [k, v] of Object.entries(o)) setFeelOverride(k, Number(v)); W.__feel = o; } catch (e) { W.__err = 'bad feel ' + String(e); } }
const onEnd = (r: unknown) => { (W.__ends as unknown[]).push(r); };
const props = { grade: 'B' as never, prq: 50, onEnd };
function PartyCupDemo() {
  const members = [{ peer: 'pA', name: 'Ana' }, { peer: 'pB', name: 'Bo' }, { peer: 'pC', name: 'Cy' }, { peer: 'pD', name: 'Dee' }, { peer: 'pE', name: 'Ed' }];
  let cup = partyCup({ id: 'pcDemo', mode: 'threevthree', size: 8, members, tier: 'pro', seed: 21 });
  const first = cup.matches.findIndex((m) => m.round === 0 && !m.winner);
  if (first >= 0 && cup.matches[first].a) cup = simulateBots(record(cup, first, cup.matches[first].a!, [21, 17]), seeded(5));
  const s: PartyState = { ...EMPTY_PARTY, status: 'live', code: 'HOOP34', you: 'pA', host: 'pA', features: ['party1', 'party2', 'bracket1'], members: members.map((m) => ({ peer: m.peer, name: m.name, pub: m.peer, connected: true, adult: true } as never)), cup };
  return <div className="mx-auto max-w-3xl p-4 text-white"><CupSection s={s} /></div>;
}
const root = createRoot(document.getElementById('root')!);
root.render(
  view === 'threevthree' ? <ThreeVThreeBabylon {...props} />
    : view === 'lastform' ? <LastFormStanding playerName="Eli" />
      : view === 'partycup' ? <PartyCupDemo />
        : <BasketballBabylon {...props} />,
);
