// models-p: ?feel=<json> applied before anything reads a knob (imported first by ./entry.ts; the zone page's own way).
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';

const q = new URLSearchParams(window.location.search);
if (q.get('feel')) { setFeelUser(true); setFeelSession(null); for (const [k, v] of Object.entries(JSON.parse(q.get('feel')!))) setFeelOverride(k, Number(v)); }
