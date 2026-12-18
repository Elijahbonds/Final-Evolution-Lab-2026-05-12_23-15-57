// ARENA GAIT, basketball (arenaGait.ts): the dribbles by speed, the defender's steps by direction, the run off the ball.
import { HOOPS_STRIDE, HOOPS_STRIDE_CAPTURE } from '../core/StrideMatch';
import { ArenaGait, WALK_MPS, loop, type ArenaClip, type ArenaGaitIn } from './arenaGait';

export class HoopsGait extends ArenaGait {
  /** `captured`: the body carries the recorded hoops runs (their strides are their own: StrideMatch). */
  constructor(private captured = false) { super(); }
  protected stride(i: ArenaGaitIn, v: number): ArenaClip {
    const s = this.captured ? HOOPS_STRIDE_CAPTURE : HOOPS_STRIDE;
    if (i.ball) {
      if (this.over(v, 4.8, 'bball_dribble_run')) return loop('bball_dribble_run', s.sprint ?? s.run);
      if (this.over(v, 2.2, 'bball_dribble_jog')) return loop('bball_dribble_jog', s.jog ?? s.run);
      if (this.over(v, 0.5, 'bball_dribble_walk')) return loop('bball_dribble_walk', s.walk ?? 1);
      return loop('bball_dribble_idle', null);
    }
    if (i.guarding) {
      if (!this.over(v, 0.6, 'bball_defend_slide_left', 'bball_defend_slide_right', 'bball_defend_backpedal', 'walk')) return loop('bball_defend_stance', null, 0.2);
      if (this.way === 'back') return loop('bball_defend_backpedal', s.byState?.defend_backpedal ?? s.slide);
      if (this.way === 'left' || this.way === 'right') {
        const hard = `bball_defend_slide_hard_${this.way}`;
        if (this.over(v, 3.2, hard)) return loop(hard, s.byState?.defend_slide_hard ?? s.slide);
        return loop(`bball_defend_slide_${this.way}`, this.way === 'right' ? s.byState?.defend_slide_right ?? s.slide : s.slide);
      }
    }
    if (this.over(v, 2.8, 'run')) return loop('run', this.captured ? HOOPS_STRIDE_CAPTURE.run : 4.8);
    if (this.over(v, 0.5, 'walk')) return loop('walk', WALK_MPS);
    return loop(i.guarding ? 'bball_defend_stance' : 'bball_idle_stand', null, 0.2);
  }
}
