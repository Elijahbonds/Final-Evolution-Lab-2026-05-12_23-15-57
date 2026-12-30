import { describe, expect, it } from 'vitest';
import { NullEngine, Scene, ShaderStore } from '@babylonjs/core';
import '@babylonjs/core/Shaders/outline.vertex';
import { hull2, headLoop, bandFitOn, closeSeam, LOOP_CLOTH, HAIR_MAX, LOOP_HEIGHT, LOOP_MID, LOOP_SECTORS, loopMesh, reach } from '@/lib/babylon/core/headLoop';
import { INK_HEX, inkStyleFor, installInkHeadMask, STORY_INK, STORY_INK_MODES, storyInkStyle } from '@/lib/babylon/visual/AnimeInk';
import { EYES_CLEAR, keepEyesClear, PASS } from '@/lib/babylon/visual/inkEyes';
import { setRunningMode } from '@/lib/babylon/core/runningMode';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';

const R = { x: 1, z: 0 }, F = { x: 0, z: 1 };
/** A head: 15 cm across, 20 cm front to back, its crown at 1.8 m; `k` pushes it out (hair). */
const head = (k = 0, from = -90, to = 90): number[] => { const o: number[] = []; for (let v = from; v <= to; v += 6) for (let u = 0; u < 360; u += 8) { const p = (v * Math.PI) / 180, t = (u * Math.PI) / 180; o.push(Math.cos(p) * Math.sin(t) * (0.075 + k), 1.68 + Math.sin(p) * 0.12, Math.cos(p) * Math.cos(t) * (0.1 + k)); } return o; };

describe('the headband lies on the head that wears it', () => {
  it('a square’s hull and its edge', () => { const h = hull2([{ a: 1, b: 1 }, { a: -1, b: 1 }, { a: 0, b: 0 }, { a: -1, b: -1 }, { a: 1, b: -1 }]); expect(h).toHaveLength(4); expect(reach(h, 0)).toBeCloseTo(1); expect(reach(h, Math.PI / 4)).toBeCloseTo(Math.SQRT2); });
  it('front and side are the head’s own, not one ring for both; over hair it is lifted, but never by more than a band leaves', () => {
    const l = headLoop(head(), null, R, F)!; const [front, side] = [l.rings[1][0], l.rings[1][LOOP_SECTORS / 4]]; expect(front).toBeGreaterThan(0.08); expect(front).toBeLessThan(0.101); expect(side).toBeGreaterThan(0.06); expect(side).toBeLessThan(0.076);
    const thin = headLoop(head(), head(0.005), R, F)!, thick = headLoop(head(), head(0.05), R, F)!; for (let i = 0; i < LOOP_SECTORS; i++) { expect(thin.rings[1][i]).toBeGreaterThanOrEqual(l.rings[1][i]); expect(thick.rings[1][i] - l.rings[1][i]).toBeLessThanOrEqual(HAIR_MAX + 1e-6); }
    expect(thick.rings).toEqual(l.rings);   // thick hair falls over the band: it lies on the head
    expect(headLoop([0, 1, 0], null, R, F)).toBeNull(); expect(headLoop([], null, R, F)).toBeNull();
  });
  it('the cloth is as high and as thick as said, closed round the head, higher at the back', () => {
    const l = headLoop(head(), null, R, F)!, m = loopMesh(l, R, F), y = (i: number): number => m.positions[i * 3 + 1]; expect(m.positions).toHaveLength(5 * (LOOP_SECTORS + 1) * 3);
    expect(y(LOOP_MID + LOOP_SECTORS / 2)).toBeGreaterThan(y(LOOP_MID)); expect(y(LOOP_MID + 2 * (LOOP_SECTORS + 1)) - y(0)).toBeCloseTo(LOOP_HEIGHT, 2);
    expect(m.positions[LOOP_MID * 3 + 2] - l.c.z).toBeCloseTo(l.rings[1][0] + LOOP_CLOTH + 0.0015, 4); for (let j = 0; j < 5; j++) for (let k = 0; k < 3; k++) expect(m.positions[(j * (LOOP_SECTORS + 1) + LOOP_SECTORS) * 3 + k]).toBeCloseTo(m.positions[j * (LOOP_SECTORS + 1) * 3 + k], 6);
  });
  it('the light does not break where the cloth joins', () => { const n = Array.from({ length: (LOOP_SECTORS + 1) * 3 * 2 }, (_, i) => (i % 3 === 0 ? 1 : 0)); n[0] = 0; n[2] = 1; closeSeam(n); for (let k = 0; k < 3; k++) expect(n[k]).toBe(n[LOOP_SECTORS * 3 + k]); expect(Math.hypot(n[0], n[1], n[2])).toBeCloseTo(1); });
  it('the owner’s locks: Karate Endless, the Physics Arena and the dunk contests keep the ring', () => { const at = (m: string): boolean => bandFitOn({ metadata: { felModeId: m } }); for (const m of ['karate', 'physics_arena', 'dunk', 'dunkduel']) expect(at(m), m).toBe(false); for (const m of ['adventure', 'onevone', 'city']) expect(at(m), m).toBe(true); });
});

describe('no red in the whites of the eyes', () => {
  it('the outline shader knows the depth pass and leaves the skin round the eyes alone; a locked mode is handed neither', () => {
    installInkHeadMask(); const read = (id: string | null): string => { setRunningMode(id); return (ShaderStore.ShadersStore as Record<string, string>).outlineVertexShader; }, now = read('adventure'), locked = read('karate'); read(null);
    expect(now).toContain('uniform vec4 color;'); expect(now).toContain(`offset>${(PASS - 1).toFixed(1)} ? offset-${PASS.toFixed(1)} : offset;`); expect(now).toContain(`smoothstep(${EYES_CLEAR[0].toFixed(3)},${EYES_CLEAR[1].toFixed(3)},distance(`); expect(now.indexOf('felInkP=mix(positionUpdated')).toBeGreaterThan(now.indexOf('vec3 felInkP=')); expect(now.indexOf('felInkP=mix(positionUpdated')).toBeLessThan(now.indexOf('vec4 worldPos='));
    expect(locked).not.toContain('uniform vec4 color;'); expect(locked).not.toContain('offset-10');
  });
  it('is put on the renderer once per game, and not in a locked one', () => {
    const e = new NullEngine(), a = new Scene(e), b = new Scene(e); setRunningMode('karate'); const was = b.getOutlineRenderer().render; keepEyesClear(b); expect(b.getOutlineRenderer().render).toBe(was);
    setRunningMode('adventure'); keepEyesClear(a); const one = a.getOutlineRenderer().render; keepEyesClear(a); expect(a.getOutlineRenderer().render).toBe(one); expect(one).not.toBe(was); setRunningMode(null); a.dispose(); b.dispose(); e.dispose();
  });
});

describe('the line round the people of the story and the city', () => {
  it('ships 2, no line (the owner, 2026-12-30, “Yes, whole game”); 0 = as it was, 1 = thin, in those places only', () => {
    expect(STORY_INK).toBe(2); expect(FEEL_KNOB_BY_ID.get('art.storyInk')?.def).toBe(2); expect(INK_HEX).toBe('#1a1230'); for (const m of STORY_INK_MODES) { expect(storyInkStyle(m, 0), m).toBeNull(); expect(inkStyleFor(m, ''), m).toBe('off'); expect(storyInkStyle(m, 1)).toBe('distance'); expect(storyInkStyle(m, 2)).toBe('off'); }
    for (const m of ['karate', 'karate-vs', 'onevone', 'dance', 'dunk', 'dunkduel']) { expect(storyInkStyle(m), m).toBeNull(); expect(storyInkStyle(m, 1), m).toBeNull(); }
  });
});
