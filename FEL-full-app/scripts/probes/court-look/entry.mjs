// court-look (owner 2026-12-26): the grade rig's static page (grade-rig/sweep-entry.mjs: the real mode through runMode; copied, so the Dunk's gym
// can be picked with ?location=gym) with the court's own painter on the window, so a
// palette can be tried on the frozen frame without a rebuild: __courtPaint(P) repaints the floor's canvas the way the game does (the paint, then
// the wear), __courtPaint(null) puts the canvas back. Read-only: nothing here ships. The probe is ../court-hours/shots.mts (LOOK=1, PALETTES=).
import { setAgentRunHooksAllowed } from '@/lib/agentRunHooks';
import { runMode, InputBus } from '@/lib/babylon';
import { MODES } from '@/lib/babylon/modes/registry';
import { TennisTiebreakMode } from '@/lib/babylon/modes/TennisMode';
import { readCourtLocation } from '@/lib/babylon/nexus/courtLocations';
import { gymPick } from '@/lib/babylon/nexus/dunkGym';
import { setFeelUser, setFeelSession, setFeelOverride } from '@/lib/feel-panel/feel';
import { drawCourtPaint } from '@/lib/babylon/nexus/courtPaint';
import { KERB_HEX, wearCourtPaint } from '@/lib/babylon/nexus/courtLocations';
import { Color3 } from '@babylonjs/core';
let kept = null;
window.__courtPaint = (P) => {
  const sc = window.__FEL_DEV__.scene, gm = sc.getMeshByName('venue_ground')?.material, tex = gm?.albedoTexture, g = tex?.getContext?.();
  if (!g) return false;
  const S = tex.getSize().width, kerbM = sc.materials.find((m) => /^loc_.*_kerb_m$/.test(m.name));
  kept ??= { img: g.getImageData(0, 0, S, S), kerb: kerbM ? kerbM.albedoColor.clone() : null, tint: gm.albedoColor.clone() };
  gm.albedoColor = P ? Color3.White() : kept.tint.clone();
  if (!P) { g.putImageData(kept.img, 0, 0); tex.update(false); if (kerbM) kerbM.albedoColor = kept.kerb.clone(); return true; }
  drawCourtPaint(g, S, P); tex.update(false);
  tex.metadata = { ...(tex.metadata ?? {}), felFloorHex: P.floor };
  if (kerbM) { wearCourtPaint(tex); kerbM.albedoColor = Color3.FromHexString(P.kerb ?? KERB_HEX); }   // (the places with a kerb are the ones whose paint is worn)
  return true;
};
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
      canvas: document.getElementById('c'), location: readCourtLocation(), ...gymPick(), input: bus, guest: !q.get('who'),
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
