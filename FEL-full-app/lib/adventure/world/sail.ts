/** lane/travel (world.seams): a door or a link asks here first: can the running world take you there without a page? The lasting stage answers; with none
 *  running (the switch off, or a page opened on its own) the answer is no and the link does what it always did. No imports: any page may ask. */
type Sail = (to: 'city' | 'coast' | 'sanctuary') => boolean;
let sail: Sail | null = null;
export function setSail(f: Sail | null): void { sail = f; }
export const sailTo: Sail = (to) => sail?.(to) ?? false;
