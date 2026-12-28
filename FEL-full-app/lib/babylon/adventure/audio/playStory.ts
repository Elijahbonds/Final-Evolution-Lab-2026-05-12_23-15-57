/**
 * The Adventure's sound on a real host (lane/open-fire: moved here from modes/AdventureMode so the battle royale has it too; before,
 * every strike, spell, dodge and landing there was silent but for the wind). The cues are audio/storySfx's; this file only plays them.
 */
import { feel } from '@/lib/feel-panel/feel';
import { playNature } from '../../audio/natureSfx';
import { SoundKit } from '../../audio/SoundKit';
import type { ActorId, AdventureActor, AdventureBus } from '../contracts';
import type { CombatSystem } from '../combat';
import { fightStateOf } from '../combat/fightState';
import type { MovementSystem } from '../movement';
import { STORY_SFX_ON, StorySfx, type StoryPlayFn } from './storySfx';

/** SoundKit's cues and the nature synths (natureSfx), as the story's sound asks for them. */
export const storyPlay: StoryPlayFn = (name, o) => {
  if (name === 'chirp' || name === 'gull' || name === 'wave') { playNature(name, o); return; }
  SoundKit.play(name, o);
};

/** What the sound needs of a running game: the yard's and the story's host, or a battle royale match. */
export interface SfxStage {
  bus: AdventureBus;
  combat: Pick<CombatSystem, 'moveLockOf' | 'swingAtOf' | 'setOnTelegraphRelease'>;
  playerId: ActorId;
  partnerId(): ActorId | null;
  actor(id: ActorId): AdventureActor | undefined;
  /** Birds and gusts over the wind bed (the story's own air). */
  ambient: boolean;
  /** lane/open-fire: how the body flies (a burst, cruise). Absent: those two are silent. */
  movement?: Pick<MovementSystem, 'inspect'>;
  /** lane/open-fire: what the partner was told to do; a new word is heard. */
  command?(): string;
}

/** The sound effects on this stage, or null with story.sfxOn 0 (the wind bed and the spoken lines only, as before). */
export function mountStorySfx(st: SfxStage, play: StoryPlayFn = storyPlay): StorySfx | null {
  if (feel('story.sfxOn', STORY_SFX_ON) < 0.5) return null;
  const sfx = new StorySfx(st.bus, {
    playerId: st.playerId,
    get partnerId() { return st.partnerId(); },
    actor: (id) => st.actor(id),
    swingLock: () => st.combat.moveLockOf(st.playerId),
    swingAt: () => st.combat.swingAtOf(st.playerId),
    doing: (d) => {
      const a = st.actor(st.playerId), f = st.movement?.inspect(st.playerId)?.flight, fs = a ? fightStateOf(a) : null;
      d.guard = !!fs?.guardWasHeld;
      d.sprint = !!fs && a!.state === 'ground' && fs.dashWasHeld && fs.xButton.guardHeld(fs.localSec);
      d.airDash = a?.state === 'air' && !!st.movement?.inspect(st.playerId)?.airDashing;
      d.burst = a?.state === 'flight' && !!f?.dashing;
      d.cruise = a?.state === 'flight' && f?.mode === 'cruise';
    },
    command: st.command ? () => st.command!() : undefined,
  }, play, Math.random, st.ambient);
  st.combat.setOnTelegraphRelease?.((actorId) => sfx.telegraphRelease(actorId));
  return sfx;
}
