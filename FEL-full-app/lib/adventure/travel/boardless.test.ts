/** lane/travel: in the garden no board comes out: the button is not offered, does nothing, and waits for no later place. */
import { expect, it } from 'vitest';
import { NO_TRAVEL, Travel, type TravelState } from './travel';

it('boardless: not offered in the air, no request, nothing ready for the landing; elsewhere as before', () => {
  let s: TravelState = NO_TRAVEL; const asked: string[] = [], me = { state: 'flight', grounded: false, pos: { x: 0, y: 9, z: 0 }, vel: { x: 0, y: 0, z: 0 }, facingYaw: 0, wantsFlight: false };
  const t = new Travel(() => me as never, { getSnapshot: () => ({ ride: 'none', boardOk: true }), request: (r) => { asked.push(r); } }, { set: (q) => { s = q; }, reset: () => {} });
  t.frame(); expect(s.board).toBe(true); t.press(); t.frame(); expect(s.ready).toBe(true);
  t.boardless = true; t.frame(); expect([s.board, s.ready]).toEqual([false, false]); t.press();
  me.state = 'ground'; me.grounded = true; t.press(); t.frame(); expect(asked).toEqual([]);
  t.boardless = false; t.press(); expect(asked).toEqual(['board']);
});
