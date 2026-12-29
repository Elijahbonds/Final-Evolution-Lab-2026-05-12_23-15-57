// grade-b (2026-12-22): the phone re-sweep's page — lane/city-c4a's static rig entry (the REAL mode through runMode, no React / Next),
// bundled by ../hoops-gap/build.mjs with ENTRY=../grade-rig/sweep-entry.mjs and measured by ../_perf-sweep.mts (PAGE=…/<tag>.html).
// ?mode=<registry key>, as city-c4a's; plus ?mode=tiebreak_v: the page /play/tiebreak really mounts since the TENNIS-TIEBREAK-FOLD
// (TennisMode.ts TennisTiebreakMode, the tennis court's tiebreak), where the registry's `tiebreak` key still names the unrouted
// TiebreakMode. ?feel=<json {knob id: value}> as city-c4a's. Read-only: nothing here ships.
import { setAgentRunHooksAllowed } from '@/lib/agentRunHooks';
import { runMode, InputBus } from '@/lib/babylon';
import { MODES } from '@/lib/babylon/modes/registry';
import { TennisTiebreakMode } from '@/lib/babylon/modes/TennisMode';
import { readCourtLocation } from '@/lib/babylon/nexus/courtLocations';
import { setFeelUser, setFeelSession, setFeelOverride } from '@/lib/feel-panel/feel';
const W = window;
W.__hudNow = {};
setAgentRunHooksAllowed(true);
(async () => {
  const q = new URLSearchParams(window.location.search);
  if (q.get('feel')) { try { const o = JSON.parse(q.get('feel')); setFeelUser(true); setFeelSession(null); for (const [k, v] of Object.entries(o)) setFeelOverride(k, Number(v)); W.__feel = o; } catch (e) { W.__err = 'bad feel ' + String(e); return; } }
  const key = q.get('mode') ?? 'threepoint';
  const def = key === 'tiebreak_v' ? TennisTiebreakMode : MODES[key];
  if (!def) { W.__err = 'no mode'; return; }
  const bus = new InputBus();
  W.__bus = bus;
  try {
    W.__stop = await runMode(def, {
      canvas: document.getElementById('c'), location: readCourtLocation(), input: bus, guest: true,
      onPhase: (p, d) => {
        W.__phase = p; (W.__marks ||= []).push([p, performance.now()]);
        if (p === 'error') W.__err = String(d);
        if (p === 'ready') setTimeout(() => { bus.emit({ t: 'button', btn: 'START', pressed: true }); bus.emit({ t: 'button', btn: 'START', pressed: false }); }, 60);
      },
      onHud: (u) => { Object.assign(W.__hudNow, u); },
      resultSink: async () => {},
    });
  } catch (e) { W.__err = String((e && e.message) || e); }
})();
