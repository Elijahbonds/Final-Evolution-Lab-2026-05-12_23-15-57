// lane/city-c10 (2026-12-17): city-c9's rig entry (the REAL mode through runMode, no React / Next; bundled by ../hoops-gap/build.mjs with
// ENTRY=../city-c10/entry.mjs), plus a party connection for the two-tab loopback and fake friends for the phone sweep:
//   ?netd=ws://127.0.0.1:<port>/party&ticket=<signed>&party=create|<CODE>   the page's party (a PartyClient on that netd) before the mode
//   &air=1       (lane/travel) the friends fly, in a plane and on a partner; with {"travel.friendsAir":1} too
//   ?fake=<n>   n friends handed to the figures (setProbeFriends) a few metres round the player, walking — the budget measures their draw
// With ?feel={"city.presence":1}. Read-only: nothing here ships.
import { setAgentRunHooksAllowed } from '@/lib/agentRunHooks';
import { runMode, InputBus } from '@/lib/babylon';
import { MODES } from '@/lib/babylon/modes/registry';
import { readCourtLocation } from '@/lib/babylon/nexus/courtLocations';
import { roomUi } from '@/lib/adventure/city/interior/cityRooms';
import { rideUi } from '@/lib/adventure/city/cityVehicles';
import { setFeelUser, setFeelSession, setFeelOverride } from '@/lib/feel-panel/feel';
import { PartyClient, __setPartyClient } from '@/lib/party/social/client';
import { cityTogether } from '@/lib/adventure/city/cityTogether';
import { setProbeFriends } from '@/lib/adventure/city/cityPresenceView';
import { togetherUi } from '@/lib/adventure/city/cityPresence';
const W = window;
W.__hudNow = {};
setAgentRunHooksAllowed(true);
(async () => {
  const q = new URLSearchParams(window.location.search);
  if (q.get('feel')) { try { const o = JSON.parse(q.get('feel')); setFeelUser(true); setFeelSession(null); for (const [k, v] of Object.entries(o)) setFeelOverride(k, Number(v)); W.__feel = o; } catch (e) { W.__err = 'bad feel ' + String(e); return; } }
  if (q.get('netd')) {
    const ticket = q.get('ticket');
    const io = {
      socket: (url) => new WebSocket(url), ticket: async () => ({ ticket, adult: !!ticket, iceServers: [] }),
      now: () => Date.now(), setTimeout: (fn, ms) => setTimeout(fn, ms), clearTimeout: (h) => clearTimeout(h),
    };
    const c = new PartyClient(io, q.get('netd'));
    __setPartyClient(c);
    W.__party = c;
    const p = q.get('party') ?? 'create';
    if (p === 'create') c.create(q.get('name') ?? 'ANA'); else c.join(p, q.get('name') ?? 'BO');
  }
  W.__together = () => { const t = cityTogether(); return t ? { available: t.available(), list: t.list(), made: t.made() } : null; };
  W.__chips = () => togetherUi.getSnapshot();
  W.__watch = async () => { const t = cityTogether(); return t ? t.askWatch() : null; };
  const def = MODES[q.get('mode') ?? 'city'];
  const bus = new InputBus();
  W.__bus = bus;
  const fake = Number(q.get('fake') ?? 0);
  try {
    W.__stop = await runMode(def, {
      canvas: document.getElementById('c'), location: readCourtLocation(), input: bus, guest: true,
      onPhase: (ph, d) => {
        W.__phase = ph; (W.__marks ||= []).push([ph, performance.now()]);
        if (ph === 'error') W.__err = String(d);
        if (ph === 'playing' && q.get('room') && !W.__roomAsked) { W.__roomAsked = true; roomUi.enter(q.get('room')); }
        if (ph === 'playing' && q.get('ride') && !W.__rideAsked) { W.__rideAsked = true; const r = q.get('ride'); setTimeout(() => rideUi.request(r), 500); setTimeout(() => rideUi.request(r), 2000); }
        if (ph === 'playing' && fake > 0 && !W.__fakes) {
          W.__fakes = true;
          const looks = [{ top: '#e11d48', bottom: '#1e293b', skin: '#8d5524', hair: '#111111', shoes: '#ffffff' }, { top: '#22c55e', bottom: '#0b1220', skin: '#f1c27d', hair: '#a0522d', shoes: '#111111' }, { top: '#f59e0b', bottom: '#334155', skin: '#c68642', hair: '#2b1a10', shoes: '#a855f7' }, { top: '#6366f1' }, {}];
          let t0 = performance.now();
          const tick = () => {
            const st = W.__CITY__?.state(); if (!st) return;
            const s = (performance.now() - t0) / 1000;
            setProbeFriends(Array.from({ length: fake }, (_, i) => {
              const a = (i / fake) * Math.PI * 2 + s * 0.25;
              return { peer: `fake${i}`, name: ['BO', 'CY', 'DEE', 'EZ', 'FAY'][i % 5], x: st.x + Math.sin(a) * (4 + i), z: st.z + Math.cos(a) * (4 + i), yaw: a + Math.PI / 2, act: 'walk', ...(q.get('air') ? { act: 'run', air: ['fly', 'plane', 'partner'][i % 3], y: st.y + 1.5 + i } : {}), look: looks[i % looks.length], at: performance.now() };
            }));
          };
          W.__fakeTimer = setInterval(tick, 50);
        }
        if (ph === 'ready') setTimeout(() => { bus.emit({ t: 'button', btn: 'START', pressed: true }); bus.emit({ t: 'button', btn: 'START', pressed: false }); }, 60);
      },
      onHud: (u) => { Object.assign(W.__hudNow, u); },
      resultSink: async () => {},
    });
  } catch (e) { W.__err = String((e && e.message) || e); }
})();
