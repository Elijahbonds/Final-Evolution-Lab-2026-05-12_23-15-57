// lane/br-online: the switch. 0 = the battle royale is offline only, as it was: no lobby row, no quick match, `?net=` ignored on its page.
// Ships 0: it needs the owner's game server redeploy and a test on real devices first (docs/BR-ONLINE.md, "The owner's steps").
// NOTE: the feel panel keeps overrides off in online runs (lib/feel-panel/sessionGate.ts), so this one is turned on here, in code.
import { feel } from '../../feel-panel/feel';

export const NET_BR_ONLINE = 0;
export const netBrOnline = (): boolean => feel('net.brOnline', NET_BR_ONLINE) >= 0.5;
