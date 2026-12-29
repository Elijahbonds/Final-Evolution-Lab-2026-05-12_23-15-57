// lane/br-online: the online match this page is in, handed from the page (which opens the socket and draws the lobby) to the mode (which
// draws the match). Null on every offline page, on every other mode's page and in every rig that does not set it.
import type { BrLink } from './attach';

let link: BrLink | null = null;
export const currentBrLink = (): BrLink | null => link;
export const setBrLink = (l: BrLink | null): void => { link = l; };
