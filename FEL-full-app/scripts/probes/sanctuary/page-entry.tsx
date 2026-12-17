// SANCTUARY page rig bundle (lane/sanctuary-calls, 2026-12-01): the REAL /play/sanctuary stage (app/play/sanctuary/stage.tsx,
// SanctuaryStage: the garden, the care card, the partner card with its look picker and rebirth panel, the touch deck), rendered with
// React into a plain page — no Next — so ./page-rig.mts can play it on a phone and take its pictures. The page's Tailwind is compiled
// by the rig from the app's own config (the story rig's way).
//   ?grown=1   a device save with a grown partner (a strideraptor at its last stage, 4 hearts, a happy
//              mood, 15 days at its last stage, care on 5 of the last 14 days), so the look picker and rebirth both have something
//              to show. Without it: the device as it is.
//   ?feel=<json>  (lane/sanctuary-finish) feel-panel values for this page, e.g. {"sanctuary.exhibitionsOn":1}
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { setAgentRunHooksAllowed } from '@/lib/agentRunHooks';
import { SanctuaryStage } from '@/app/play/sanctuary/stage';
import { emptyAdventureSave, type AdventureSave } from '@/lib/babylon/adventure/contracts';
import { createCreaturePartner } from '@/lib/babylon/adventure/partner/defs';
import { storeAdventureSave } from '@/lib/babylon/adventure/save/deviceStore';
import { adventureSavePolicy } from '@/lib/babylon/adventure/save/policy';
import { careEvent, careTrain, type TrainDay } from '@/lib/sanctuary/growth';
import { dayOf, freshCare } from '@/lib/sanctuary/care';
import { withCare } from '@/lib/sanctuary/save';
import { LAST_FLAG, withCareDay } from '@/lib/sanctuary/rebirth';
import { SINCE_FLAG } from '@/lib/sanctuary/custom';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';

setAgentRunHooksAllowed(true);
const q = new URLSearchParams(window.location.search);
if (q.get('feel')) { setFeelUser(true); setFeelSession(null); for (const [k, v] of Object.entries(JSON.parse(q.get('feel')!))) setFeelOverride(k, Number(v)); }   // lane/sanctuary-finish
if (q.get('grown') === '1') {
  try { localStorage.clear(); } catch { /* none */ }
  const now = Date.now(), today = dayOf(now);
  let def = createCreaturePartner({ id: 'partner', speciesId: 'strideraptor', name: 'Zephyr' })!;
  let t: TrainDay = { day: 0, xp: 0 };
  for (let d = 0; d < 30 && def.creature!.stage < 2; d++) for (let i = 0; i < 8; i++) { const r = careTrain(def, careEvent('feed', 'blue', 1), d, t); def = r.def; t = r.day; }
  def.bond = 42;
  let save: AdventureSave = { ...emptyAdventureSave(now), partner: def };
  save.story.flags[LAST_FLAG] = today - 15;
  save.story.flags[SINCE_FLAG] = Math.floor(now / 60_000) - 19 * 1440;
  for (const d of [today - 12, today - 9, today - 6, today - 3, today - 1]) save = withCareDay(save, d) ?? save;
  save = withCare(save, 'partner', { ...freshCare(now, true), mood: 82, aff: 85 });
  storeAdventureSave(save, { now, policy: adventureSavePolicy({ signedIn: false }) });
}
createRoot(document.getElementById('root')!).render(createElement(SanctuaryStage, { signedIn: false }));
