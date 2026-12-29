import { describe, expect, it } from 'vitest';
import { atStreetDoor } from './onGround';
import { spotAtAll, SPORT_SPOTS } from '@/lib/adventure/coast/zoneTown';

describe('a door card belongs to somebody on the ground', () => {
  const at = (state: string, y: number, g = 0) => atStreetDoor({ state, pos: { y } }, g);
  it('on foot, on the board and in a jump: yes', () => { expect(at('ground', 0)).toBe(true); expect(at('air', 2.4)).toBe(true); expect(at('ground', 9.5, 9)).toBe(true); });
  it('flying past at any height, or on the roof: no', () => { expect(at('flight', 1)).toBe(false); expect(at('flight', 44)).toBe(false); expect(at('ground', 14)).toBe(false); });
  it('the spots themselves only know the map, so the modes have to ask', () => { const s = SPORT_SPOTS[0]; expect(spotAtAll(s.at[0], s.at[1])).not.toBeNull(); });
});
