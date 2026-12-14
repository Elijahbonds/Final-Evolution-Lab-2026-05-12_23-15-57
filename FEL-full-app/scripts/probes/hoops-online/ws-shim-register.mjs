// lane/hoops-online PROBE ONLY: `node --import ./ws-shim-register.mjs` maps the bare 'ws' to ws-shim.mjs (see that file for why).
import { register } from 'node:module';
const shim = new URL('./ws-shim.mjs', import.meta.url).href;
register(`data:text/javascript,export async function resolve(s, c, n) { return s === 'ws' ? { url: ${JSON.stringify(shim)}, shortCircuit: true } : n(s, c); }`);
