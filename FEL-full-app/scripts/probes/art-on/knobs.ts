// lane/art-on: ?feel=<json> sets feel knobs on a probe page. Imported first, so every module that asks for a knob gets the answer from the start.
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
const said = new URLSearchParams(window.location.search).get('feel');
if (said) { setFeelUser(true); setFeelSession(null); for (const [k, v] of Object.entries(JSON.parse(said) as Record<string, number>)) setFeelOverride(k, Number(v)); }
