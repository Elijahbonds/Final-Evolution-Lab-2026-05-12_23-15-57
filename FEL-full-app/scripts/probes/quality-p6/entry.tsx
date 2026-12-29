// QUALITY-P6 (2026-12-29): the visual-pass screens rig (../visual-pass/screens-entry.tsx: the real page modules, no server, no
// database, every API answering empty) with feel-panel switches set from the address, so a screen can be pictured with a
// switch that ships 0 turned on:   index.html#landing?feel=ui.kitButtons:1,ui.monoOnlyNumbers:1
// The switches are set before the page's module is loaded, the way the owner's panel would have them on a reload.
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { monoWordsOn, typeSnapOn } from '@/lib/ui/pageFrame';

(async () => {
  const q = new URLSearchParams(location.hash.split('?')[1] ?? '');
  const pairs = (q.get('feel') ?? '').split(',').filter(Boolean);
  if (pairs.length) {
    setFeelUser(true); setFeelSession(null);
    for (const p of pairs) { const [id, v] = p.split(':'); setFeelOverride(id, Number(v)); }
  }
  // the rig does not draw app/layout.tsx, so it sets what the layout's switches would
  if (typeSnapOn()) document.documentElement.dataset.felTypeSnap = '1';
  if (monoWordsOn()) document.documentElement.dataset.felMonoWords = '1';
  await import('../visual-pass/screens-entry');
})().catch((e) => { document.body.dataset.a11yError = String(e?.stack ?? e); });
