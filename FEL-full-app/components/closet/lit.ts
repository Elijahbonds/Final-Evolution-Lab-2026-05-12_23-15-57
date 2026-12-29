import { COLOR } from '@/lib/design/tokens';

/** A picked / unpicked button in the new builder's panels. */
export const lit = (on: boolean) => ({ borderColor: on ? COLOR.cyan : 'rgba(255,255,255,0.12)', backgroundColor: on ? 'rgba(0,229,255,0.12)' : 'rgba(255,255,255,0.02)', color: on ? '#fff' : 'rgba(255,255,255,0.75)' });
