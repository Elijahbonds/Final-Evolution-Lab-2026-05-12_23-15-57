// lane/city-c9 (2026-12-17): city-c4a's rig entry (the REAL mode through runMode, no React / Next; bundled by ../hoops-gap/build.mjs
// with ENTRY=../city-c9/entry.mjs), plus ?ride=<bike|board>: once play starts it asks the ride the page's chip or rack card asks
// (rideUi.request; the board rolls where the ground is flat and nobody stands near, a bike only at a rack), so the phone sweep
// measures the frame with the ridden vehicle drawn. ?room=<id> as city-c4a's. Read-only: nothing here ships.
import { setAgentRunHooksAllowed } from '@/lib/agentRunHooks';
import { runMode, InputBus } from '@/lib/babylon';
import { MODES } from '@/lib/babylon/modes/registry';
import { readCourtLocation } from '@/lib/babylon/nexus/courtLocations';
import { roomUi } from '@/lib/adventure/city/interior/cityRooms';
import { rideUi } from '@/lib/adventure/city/cityVehicles';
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
        if (p === 'playing' && q.get('ride') && !W.__rideAsked) { W.__rideAsked = true; const r = q.get('ride'); setTimeout(() => rideUi.request(r), 500); setTimeout(() => rideUi.request(r), 2000); }
        W.__ride = () => rideUi.getSnapshot();
        if (p === 'ready') setTimeout(() => { bus.emit({ t: 'button', btn: 'START', pressed: true }); bus.emit({ t: 'button', btn: 'START', pressed: false }); }, 60);
      },
      onHud: (u) => { Object.assign(W.__hudNow, u); },
      resultSink: async () => {},
    });
  } catch (e) { W.__err = String((e && e.message) || e); }
})();
