/** The switch of react.ts and the Coast's old lamps on its own (lane/world-change). */
import { feel } from '@/lib/feel-panel/feel';

/** world.changeReact: 1 = changes act on each other, darkness hides you, and light wakes the old lamps on Palm Key. Ships 0. */
export const WORLD_CHANGE_REACT = 0;
export const worldChangeReactOn = (): boolean => feel('world.changeReact', WORLD_CHANGE_REACT) >= 0.5;
