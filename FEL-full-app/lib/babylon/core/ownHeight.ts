/**
 * YOUR OWN HEIGHT, EVERYWHERE (lane/travel, world.seams): the city and the Coast draw you at your playing height; the Sanctuary and the story drew
 * the standard body, so you changed size on the way in. The same two calls the Coast makes, for the places that had none. Drawing only: the body
 * the sim moves, hits and is hit by is the one it always was. With the switch off nothing is asked and nothing is scaled.
 */
import type { SpawnedCharacter } from './CharacterLibrary';
import { applyProportions } from './playerIdentity';
import { applyDrawnHeight, shouldDrawPlayingHeight } from './drawnHeight';
import { loadRatedTuning, ratedLookScale, type RatedRun } from '../hoops/ratedPlay';
import { worldSeamsOn } from '@/lib/adventure/world/seam';

type Draw = (me: SpawnedCharacter, k: number) => void;
/** True when the body was scaled. Never throws: whatever goes wrong, you keep the standard height. */
export async function drawOwnHeight(scene: { metadata: unknown; isDisposed: boolean }, me: SpawnedCharacter,
  o: { on?: () => boolean; load?: (metadata: unknown) => Promise<RatedRun>; draw?: Draw } = {}): Promise<boolean> {
  if (!(o.on ?? worldSeamsOn)()) return false;
  try {
    const r = await (o.load ?? loadRatedTuning)(scene.metadata), k = ratedLookScale(r);
    if (!shouldDrawPlayingHeight(k, r.why === 'rated') || scene.isDisposed) return false;
    (o.draw ?? ((b, s) => applyDrawnHeight(b, s, applyProportions)))(me, k);
    return true;
  } catch { return false; }
}
