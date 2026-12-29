// LOCK-SWARM rig entry (lane/lock-swarm, 2026-12-28; after fight-moves' own): the REAL modes, no Next. `?face=story` mounts /play/adventure;
// otherwise a registry mode through runMode (`?mode=adventure` is the yard). `?feel=<json>` sets feel-panel values. window.__LS: the monsters.
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { setAgentRunHooksAllowed } from '@/lib/agentRunHooks';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { InputBus, runMode } from '@/lib/babylon';
import { MODES } from '@/lib/babylon/modes/registry';
import { readCourtLocation } from '@/lib/babylon/nexus/courtLocations';
import { AdventureStoryStage } from '@/app/play/adventure/stage';
import { MONSTERS } from '@/lib/babylon/adventure/combat/monsters/defs';

const W = window as unknown as Record<string, unknown>;
W.__LS = { MONSTERS };
setAgentRunHooksAllowed(true);
const q = new URLSearchParams(window.location.search);
if (q.get('feel')) { setFeelUser(true); setFeelSession(null); for (const [k, v] of Object.entries(JSON.parse(q.get('feel')!))) setFeelOverride(k, Number(v)); }
if (q.get('face') === 'story') createRoot(document.getElementById('root')!).render(createElement(AdventureStoryStage, { signedIn: false }));
else {
  document.getElementById('root')!.innerHTML = '<canvas id="c" style="position:fixed;inset:0;width:100%;height:100%"></canvas>';
  const bus = new InputBus();
  W.__bus = bus;
  const def = (MODES as Record<string, Parameters<typeof runMode>[0]>)[q.get('mode') ?? 'adventure'];
  void runMode(def, {
    canvas: document.getElementById('c') as HTMLCanvasElement, location: readCourtLocation(), input: bus,
    onPhase: (p: string, d?: unknown) => { W.__phase = p; if (p === 'error') W.__err = String(d); }, onHud: () => {}, resultSink: async () => {},
  } as unknown as Parameters<typeof runMode>[1]).catch((e: unknown) => { W.__err = String((e as Error)?.message ?? e); });
}
