import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { shouldSwatStartLiveBoard } from '../hoops/swatLiveBoard';
import { setHoopsPhase4ServerFlags, resetHoopsPhase4ServerFlags } from '../hoops/phase4Switches';

afterEach(() => resetHoopsPhase4ServerFlags());

describe('#21 Swats go straight to a live rebound (hoops.swatLiveBoardOn)', () => {
  it('switch 0 keeps 900 ms pause for swats and rattled-out dunks', () => {
    expect(shouldSwatStartLiveBoard(true)).toBe(false);
    expect(shouldSwatStartLiveBoard(false)).toBe(false);
  });

  it('switch 1 starts live board on swat frame, while rattled-out rival dunk stays on 900 ms pause', () => {
    setHoopsPhase4ServerFlags({ swatLiveBoardOn: true });
    expect(shouldSwatStartLiveBoard(true)).toBe(true);
    expect(shouldSwatStartLiveBoard(false)).toBe(false);
  });

  it('all 6 swat sites in OneVOneMode.ts and ThreeVThreeMode.ts wire shouldSwatStartLiveBoard', () => {
    const oneVOne = readFileSync(resolve(__dirname, 'OneVOneMode.ts'), 'utf8');
    const threeVThree = readFileSync(resolve(__dirname, 'ThreeVThreeMode.ts'), 'utf8');
    const oneMatches = oneVOne.match(/shouldSwatStartLiveBoard\(/g) ?? [];
    const threeMatches = threeVThree.match(/shouldSwatStartLiveBoard\(/g) ?? [];
    expect(oneMatches.length).toBe(3);
    expect(threeMatches.length).toBe(3);
    expect(oneVOne).toContain('shouldSwatStartLiveBoard(swatted)');
    expect(threeVThree).toContain('shouldSwatStartLiveBoard(swatted)');
  });
});
