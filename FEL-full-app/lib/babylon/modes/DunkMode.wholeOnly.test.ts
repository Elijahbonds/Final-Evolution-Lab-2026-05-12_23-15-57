// lane/motion-dunks: the between-the-legs' switch brings its one take to the player's body and NO OTHER CLIP: it leaves
// every other captured move behind anim.captureMovesOn, which still ships 0.
import { SPIN_BODY_ON } from '../anim/authored/turnBody';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CAPTURE_MOVES_ON, capturedBuilders, captureMovesLevel } from '../anim/captureClip';
import { CAPTURED_MOVES } from '../anim/authored/capturedMoves';
import { LOB_CATCH_CLIP_T } from '../core/DunkLob';
import { AUT_360, DUNK_TRICKS, SIGNATURE_DUNKS } from '../core/DunkSystem';
import { AUT_TAKE, BETWEEN_LEGS, SCOOP_360, SCOOP_LOB, WHOLE_AUT_ON, WHOLE_DUNK_ON, WHOLE_LOB_SCOOP_ON, WHOLE_SCOOP_ON } from '../core/WholeDunk';

const code = readFileSync('lib/babylon/modes/DunkMode.ts', 'utf8');
describe('only this dunk goes on', () => {
  it('the take is on (the owner\'s yes), and the other captures stay off', () => { expect(WHOLE_DUNK_ON).toBe(1); expect(CAPTURE_MOVES_ON).toBe(0); expect(captureMovesLevel()).toBe(0); });
  it('the clip table is the one it was: not one move is swapped, not one is added', () => {
    const table: [string, () => null][] = [['dunk_between_legs', () => null], ['jump_shot', () => null]]; expect(capturedBuilders(null as never, null as never, CAPTURED_MOVES, table)).toBe(table);
  });
  it('the take has a name of its own, which no table and no mode plays', () => { expect(BETWEEN_LEGS.clip).toBe('dunk_whole_between_legs'); expect(CAPTURED_MOVES[BETWEEN_LEGS.clip]?.way?.length).toBeGreaterThan(0); expect(code).not.toContain("'dunk_whole_between_legs'"); });
  it('the player alone builds it, by its own switch and not by the captures\' level', () => { expect(code.match(/buildCaptureClip\(/g)).toHaveLength(5); expect(code).toMatch(/if \(whole\.scoop && spinBodyOn\(\)\) \{[^\n]*\n[^\n]*buildCaptureClip\(ctx\.scene, player\.skeleton, SCOOP_ONE\.clip/); expect(code).toMatch(/buildCaptureClip\(ctx\.scene, player\.skeleton, BETWEEN_LEGS\.clip/); expect(code).not.toMatch(/whole\.body = captureMovesLevel/); });
  it('the 360 scoop is a second take, on since the owner saw it (2026-12-28), behind a switch of its own', () => {
    expect(WHOLE_SCOOP_ON).toBe(1); expect(SCOOP_360.trick).toBe('spin360'); expect(CAPTURED_MOVES[SCOOP_360.clip]?.way?.length).toBeGreaterThan(0);
    expect(code).toMatch(/feel\('anim\.wholeScoopOn', WHOLE_SCOOP_ON\) >= 0\.5\) \{[^\n]*\n\s*if \(!takes\.has\(SCOOP_360\.clip\)\) \{ const g = buildCaptureClip/);
  });
  it('the 360 scoop off a lob is a third, off, and the only lob met early: every other keeps its catch', () => {
    expect(WHOLE_LOB_SCOOP_ON).toBe(0); expect(SCOOP_LOB.trick).toBe('spin360'); expect(CAPTURED_MOVES[SCOOP_LOB.clip]?.way?.length).toBeGreaterThan(0);
    expect(code).toMatch(/feel\('anim\.wholeLobScoopOn', WHOLE_LOB_SCOOP_ON\) >= 0\.5\) \{[^\n]*\n\s*if \(!takes\.has\(SCOOP_LOB\.clip\)\) \{ const g = buildCaptureClip/);
    expect(LOB_CATCH_CLIP_T).toBe(0.62); expect(code.match(/lobScoop\.called = true/g)).toHaveLength(1);   // one place calls it, and it asks for the take first
    expect(code).toMatch(/function callLobScoop[^\n]*\n\s*if \(!whole\.lob \|\| !lob\.live \|\| lob\.kind !== 'plain'/);
  });
  it('AUT 360 is a fourth, off, on the 360 press with the two-hand stick held, under its own label and the FLIGHT NIGHT credit', () => {
    expect(WHOLE_AUT_ON).toBe(0); expect(AUT_TAKE.trick).toBe(AUT_360.id); expect(AUT_TAKE.both).toBe(true); expect(CAPTURED_MOVES[AUT_TAKE.clip]?.way?.length).toBeGreaterThan(0); expect(AUT_360.label).toBe('AUT 360');
    expect(DUNK_TRICKS.some((t) => t.id === AUT_360.id)).toBe(false);   // no press of its own: it is only ever asked for through the 360's
    expect(SIGNATURE_DUNKS.find((d) => d.id === 'aut360')).toMatchObject({ air: ['aut360'], name: 'AUT 360', by: 'FLIGHT NIGHT' });
    expect(code).toContain("return t.id === 'spin360' && !!whole.aut && whole.ok && trickLabels.length === 0 && !armedAir && clipTime <= WHOLE_CALL_BY && stickUpInAir && stickIsUp();");
    expect(code).toContain("const up = stickIsUp(); stickX = e.x; stickY = e.y; if (!stickIsUp()) stickUpInAir = false; else if (!up) stickUpInAir = phase === 'cinematic';");   // held up from the run-up, it is the 360 it always was
    expect(code.match(/autAsked\(/g)).toHaveLength(2); expect(code).toContain('const asked = flight.peek(e), trick = asked && autAsked(asked) ? AUT_360 : asked;');   // the one press that asks it
    expect(code).toMatch(/feel\('anim\.wholeAutOn', WHOLE_AUT_ON\) >= 0\.5\) \{[^\n]*\n\s*if \(!takes\.has\(AUT_TAKE\.clip\)\) \{ const g = buildCaptureClip/);
  });
  it('no other dunk knows about it: only the between-the-legs and the 360, called as the first trick, go into their takes', () => {
    expect(code.match(/wholeWanted\(\)/g)).toHaveLength(4); expect(code).toContain("scoopOff(wholeWanted() ? 'two' : 'one'); whole.ground = true;"); expect(code).toContain("if (!whole.ground) scoopOff(whole.one ? 'one' : 'two');");   // the call on the ground, which foot it is off, the launch, which only notes that it may be called, and the words on the run
    expect(code).toContain('also: wholeWanted() ? (whole.scoop ? `${WHOLE_TEACH} · ${SCOOP_TEACH}` : WHOLE_TEACH) : whole.scoopOne && wholeWanted(\'one\') ? SCOOP_TEACH : undefined });');
    expect(code).toContain('whole.ok = wholeWanted(); whole.slam = false;'); expect(code).toContain('const floor = whole.ground && (whole.ok || (whole.one && whole.pick === whole.scoop));'); expect(code).toContain('else if (floor) wholeStart(ctx); else whole.want = 0;');
    expect(code.match(/whole\.ground = true/g)).toHaveLength(1); expect(code).toMatch(/function groundCall[^\n]*\n[^\n]*const spun = \(heldDpad === 'right' \|\| \(!heldDpad && stickCallsRight\(stickX, stickY\)\)\) && !!whole\.scoop;[^\n]*\n[^\n]*e\.btn !== 'B' \|\| \(heldDpad !== 'down' && !spun\) \|\| phase !== 'charge' \|\| !gatherRun/);   // DOWN + B, and RIGHT + B (the d-pad or the stick) only while the scoop's own switch is on
    expect(code).toContain("if (!wholeWanted() && !(spun && spinBodyOn() && wholeWanted('one'))) return false;");
    expect(code.match(/wholeCall\(ctx, /g)).toHaveLength(2); expect(code).toContain("if (armedAir && !whole.on && phase === 'cinematic' && trickLabels.length === 0 && clipTime >= WHOLE_FEET_OFF_SEC) wholeCall(ctx, ownTake(armedAir.id), armedAir.id);"); expect(code).toContain('const own = trickLabels.length !== 1 ? null : ownTake(trick.id);'); expect(code).toContain('function ownTake(id: string): WholeBody | null { return id === BETWEEN_LEGS_ID ? whole.first : id === SCOOP_360.trick ? whole.scoop : id === AUT_360.id ? whole.aut : (id === SPIN_720.id || id === MILL_360_ID) && spinBodyOn() ? whole.scoop : null; }');   // the 720 and the 360 windmill only while the family's own switch is on
    expect(SPIN_BODY_ON).toBe(1); expect(code).toContain("whole.one = !whole.ok && spinBodyOn() && wholeWanted('one');"); expect(code).toContain('!(whole.ok || (whole.one && b === whole.scoop))');   // off one foot: the scoop alone, by that switch
    expect(code.match(/whole\.on = true/g)).toHaveLength(3); expect(code).toContain('if (whole.slam) wholeFall()');   // the two calls, and the fall after ITS hang
  });
  it('every take built here is made right-handed like the other dunk clips: they are mirrored at load, before it exists', () => {
    const built = code.split('\n').filter((l) => l.includes('buildCaptureClip(')); expect(built.length).toBeGreaterThan(0);
    for (const l of built) expect(l).toMatch(/if \(g\) \{ player\.animator\.register\(g\); if \(RIGHT_HANDED\) mirrorGroupsInPlace\(\[g\], player\.skeleton\); \}/);
  });
});
