// lane/city-c4a (2026-12-16; lane/physics-arena's rig entry, plus ?room=<id>): the REAL mode through runMode, no React / Next (bundled by
// ../hoops-gap/build.mjs with ENTRY=../city-c4a/entry.mjs). ?room=<arts place id> asks the city to open that room once play starts
// (the same ask the page's "Go inside" button makes), so the phone sweep measures the frame inside it. Read-only: nothing here ships.
import { setAgentRunHooksAllowed } from '@/lib/agentRunHooks';
import { runMode, InputBus } from '@/lib/babylon';
import { MODES } from '@/lib/babylon/modes/registry';
import { readCourtLocation } from '@/lib/babylon/nexus/courtLocations';
import { roomUi } from '@/lib/adventure/city/interior/cityRooms';
import { setFeelUser, setFeelSession, setFeelOverride } from '@/lib/feel-panel/feel';
const W = window;
W.__hudNow = {};
setAgentRunHooksAllowed(true);
(async () => {
  const q = new URLSearchParams(window.location.search);
  // ?feel=<json {knob id: value}>: the run on those feel-panel values (the look pass's A/B: {"arena.setV1":1})
  if (q.get('feel')) { try { const o = JSON.parse(q.get('feel')); setFeelUser(true); setFeelSession(null); for (const [k, v] of Object.entries(o)) setFeelOverride(k, Number(v)); W.__feel = o; } catch (e) { W.__err = 'bad feel ' + String(e); return; } }
  const def = MODES[q.get('mode') ?? 'physics_arena'];
  if (!def) { W.__err = 'no mode'; return; }
  const bus = new InputBus();
  W.__bus = bus;
  try {
    W.__stop = await runMode(def, {
      canvas: document.getElementById('c'), location: readCourtLocation(), input: bus, guest: true,
      onPhase: (p, d) => {
        W.__phase = p; (W.__marks ||= []).push([p, performance.now()]);
        if (p === 'error') W.__err = String(d);
        if (p === 'playing' && q.get('room') && !W.__roomAsked) { W.__roomAsked = true; roomUi.enter(q.get('room')); }
        if (p === 'ready') setTimeout(() => { bus.emit({ t: 'button', btn: 'START', pressed: true }); bus.emit({ t: 'button', btn: 'START', pressed: false }); }, 60);
      },
      onHud: (u) => { Object.assign(W.__hudNow, u); },
      resultSink: async () => {},
    });
  } catch (e) { W.__err = String((e && e.message) || e); }
})();
