// ARENA GAIT, soccer (arenaGait.ts): the runner's gears, the ball at the feet, and the keeper's side-steps along his line.
import { GEAR_CLIPS, StridePhase, gearFor, gearOfClip } from '../anim/runGears';
import { ArenaGait, loop, type ArenaClip, type ArenaGaitIn } from './arenaGait';

/** assumption: the soccer dribble's own pace — it is not measured; the hoops jog's is the nearest captured stride. */
const SOCCER_DRIBBLE_MPS = 3.6;

export class FieldGait extends ArenaGait {
  private phase = new StridePhase();
  constructor(private keeper = false) { super(); }
  protected phaseOf(clip: string): number | undefined { return gearOfClip(clip) ? this.phase.value : undefined; }
  protected stepPhase(clip: string, rate: number, dt: number): void { this.phase.step(clip, rate, dt); }
  protected stride(i: ArenaGaitIn, v: number): ArenaClip {
    if (this.keeper) return this.goalLine(v);
    if (i.ball && this.over(v, 1.2, 'soccer_dribble_jog')) return loop('soccer_dribble_jog', SOCCER_DRIBBLE_MPS);
    const g = gearFor(v, gearOfClip(this.cur));
    return g === 'idle' ? loop('idle_stand', null, 0.2) : loop(GEAR_CLIPS[g].clip, GEAR_CLIPS[g].mps);
  }
  private goalLine(v: number): ArenaClip {
    if (this.over(v, 3.5, 'freerun_run')) return loop('freerun_run', GEAR_CLIPS.run.mps);
    if ((this.way === 'left' || this.way === 'right') && this.over(v, 0.6, 'strafe_left', 'strafe_right')) return loop(`strafe_${this.way}`, 1.0);
    return loop('keeper_set', null, 0.2);
  }
}
