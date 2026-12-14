// lane/hoops-powers RIG ENTRY: the real 1v1 / 3v3 STAGES (the React host with its HUD and the READY card), bundled by ./build.mjs with
// esbuild — no Next server, no database. ?view=onevone | threevthree, plus the page's own query (?seed=, ?tier=). ?feel=<json> plays on
// those feel values (the hoops-gap rig's seam; a real run never can — the session gate holds overrides off there).
import React from 'react';
import { createRoot } from 'react-dom/client';
import BasketballBabylon from '@/components/games/basketball-babylon';
import ThreeVThreeBabylon from '@/components/games/three-v-three-babylon';
import { setAgentRunHooksAllowed } from '@/lib/agentRunHooks';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';

const W = window as unknown as Record<string, unknown>;
W.__ends = [];
setAgentRunHooksAllowed(true);
const q = new URLSearchParams(window.location.search);
if (q.get('feel')) { try { const o = JSON.parse(q.get('feel')!); setFeelUser(true); setFeelSession(null); for (const [k, v] of Object.entries(o)) setFeelOverride(k, Number(v)); W.__feel = o; } catch (e) { W.__err = 'bad feel ' + String(e); } }
const props = { grade: 'B' as never, prq: 50, onEnd: (r: unknown) => { (W.__ends as unknown[]).push(r); } };
createRoot(document.getElementById('root')!).render(q.get('view') === 'threevthree' ? <ThreeVThreeBabylon {...props} /> : <BasketballBabylon {...props} />);
