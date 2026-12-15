// faceLife — the face's timing and choices, pure (lane/players-cc0, 2026-12-07).
import { describe, expect, it } from 'vitest';
import { NullEngine, Scene } from '@babylonjs/core';
import {
  BLINK_LEN_S, BLINK_MAX_S, BLINK_MIN_S, FACE_EXPRESSIONS, blinkCurve, clipExpression, faceMoment, lookWeights, momentExpression,
  mountFaceLife, nextBlinkS, rigSink, type FaceSink,
} from './faceLife';
import { PHONE_SHAPES } from './faceRig';

describe('the blink', () => {
  it('closes fast, holds, opens slower, and is open outside it', () => {
    expect(blinkCurve(-0.01)).toBe(0);
    expect(blinkCurve(0)).toBe(0);
    expect(blinkCurve(0.07)).toBe(1);
    expect(blinkCurve(0.09)).toBe(1);
    expect(blinkCurve(BLINK_LEN_S)).toBe(0);
    expect(blinkCurve(BLINK_LEN_S + 0.5)).toBe(0);
    expect(blinkCurve(0.035)).toBeGreaterThan(0.3);
    expect(blinkCurve(0.17)).toBeLessThan(1); expect(blinkCurve(0.17)).toBeGreaterThan(0);
    expect(BLINK_LEN_S).toBeLessThan(0.3);
  });
  it('comes every 2–6 s (the bar: PLAN-ART-10PHASE A "Life")', () => {
    expect(nextBlinkS(0)).toBe(BLINK_MIN_S); expect(nextBlinkS(1)).toBe(BLINK_MAX_S);
    expect([BLINK_MIN_S, BLINK_MAX_S]).toEqual([2, 6]);
    expect(nextBlinkS(2)).toBe(6); expect(nextBlinkS(-1)).toBe(2);
  });
});

describe('the look', () => {
  const deg = { eyeLookOutLeft: 29, eyeLookInRight: 28, eyeLookInLeft: 29, eyeLookOutRight: 29, eyeLookUpLeft: 14.5, eyeLookUpRight: 14.5, eyeLookDownLeft: 24, eyeLookDownRight: 24 };
  it('to the character\'s left: the left eye looks out, the right eye in', () => {
    const w = lookWeights((14.5 * Math.PI) / 180, 0, deg);
    expect(w.eyeLookOutLeft).toBeCloseTo(0.5, 2); expect(w.eyeLookInRight).toBeCloseTo(14.5 / 28, 2);
    expect(w.eyeLookInLeft).toBeUndefined(); expect(w.eyeLookOutRight).toBeUndefined();
  });
  it('to the right and down, clamped at the shape', () => {
    const w = lookWeights(-1, -1, deg);
    expect(w.eyeLookInLeft).toBe(1); expect(w.eyeLookOutRight).toBe(1); expect(w.eyeLookDownLeft).toBe(1); expect(w.eyeLookDownRight).toBe(1);
    expect(lookWeights(0, 0.1, deg).eyeLookUpLeft).toBeCloseTo(0.1 / ((14.5 * Math.PI) / 180), 5);
  });
});

describe('what the face does', () => {
  it('reads the clips: shots and gathers strain, a dunk strains harder, a celebration shouts', () => {
    expect(clipExpression('bball_jumpshot_mocap')).toBe('effort');
    expect(clipExpression('jumper')).toBe('effort');
    expect(clipExpression('layup')).toBe('effort');
    expect(clipExpression('dunk_charge_gather')).toBe('dunk');
    expect(clipExpression('bball_score_celebrate')).toBe('shout');
    expect(clipExpression('dunk_score_hang')).toBe('shout');
    expect(clipExpression('idle_stand')).toBeNull();
    expect(clipExpression('bball_mc_dribble_run')).toBeNull();
    expect(clipExpression('shot_clock')).toBeNull();
    expect(clipExpression(null)).toBeNull();
  });
  it('answers the booth: a big play shouts, a small make smiles, a block surprises', () => {
    expect(momentExpression('dunk', 0.7)).toBe('shout');
    expect(momentExpression('buzzer', 1)).toBe('shout');
    expect(momentExpression('make', 0.9)).toBe('shout');
    expect(momentExpression('make', 0.5)).toBe('smile');
    expect(momentExpression('block', 0.8)).toBe('surprise');
    expect(momentExpression('groan', 1)).toBeNull();
  });
  it('every expression uses only the brief\'s names (and `jaw`, the body\'s own jaw shape)', () => {
    const brief = /^(eye(Blink|Squint|Wide|LookUp|LookDown|LookIn|LookOut)(Left|Right)|brow(Down(Left|Right)|InnerUp|OuterUp(Left|Right))|jaw|jawForward|mouth[A-Z][A-Za-z]*|cheek[A-Z][A-Za-z]*|nose(Sneer)(Left|Right))$/;
    for (const e of Object.values(FACE_EXPRESSIONS)) for (const [n, w] of Object.entries(e)) { expect(n).toMatch(brief); expect(w).toBeGreaterThan(0); expect(w).toBeLessThanOrEqual(1); }
  });
  it('a phone carries every shape the expressions and the blink need, but no brow shape', () => {
    const need = new Set<string>(['eyeBlinkLeft', 'eyeBlinkRight', 'jawDrop', 'mouthSmileLeft', 'mouthStretchLeft', 'mouthPressLeft']);
    for (const n of need) expect(PHONE_SHAPES).toContain(n);
    expect(PHONE_SHAPES.some((n) => n.startsWith('brow'))).toBe(false);
  });
});

describe('the driver on a scene', () => {
  function stage() { const engine = new NullEngine(); const scene = new Scene(engine); return { engine, scene }; }
  const sinkOf = (names: string[]) => { const w = new Float32Array(names.length); return { w, sink: rigSink({ names, weights: w }) as FaceSink, at: (n: string) => w[names.indexOf(n)] }; };
  const names = ['eyeBlinkLeft', 'eyeBlinkRight', 'jawDrop', 'mouthSmileLeft', 'mouthSmileRight', 'browDownLeft', 'browDownRight', 'mouthPressLeft', 'mouthStretchLeft', 'eyeLookOutLeft'];
  const step = (scene: Scene, n: number) => { const e = scene.getEngine() as NullEngine & { getDeltaTime(): number }; e.getDeltaTime = () => 33; for (let i = 0; i < n; i++) { scene.onBeforeRenderObservable.notifyObservers(scene); scene.onAfterRenderObservable.notifyObservers(scene); } };

  it('blinks on its own within the first 4 s, and the look follows the gaze', () => {
    const { engine, scene } = stage();
    const { sink, at } = sinkOf(names);
    let shut = 0;
    const h = mountFaceLife(scene, sink, { clip: () => 'idle_stand', gaze: () => ({ yaw: 0.2, pitch: 0 }), eyeLookDeg: { eyeLookOutLeft: 29 } });
    scene.onAfterRenderObservable.add(() => { shut = Math.max(shut, at('eyeBlinkLeft')); });
    step(scene, 120);
    expect(h.blinks).toBeGreaterThan(0); expect(shut).toBeGreaterThan(0.9);
    expect(at('eyeLookOutLeft')).toBeCloseTo(0.2 / ((29 * Math.PI) / 180), 3);
    h.dispose(); expect(at('eyeLookOutLeft')).toBe(0);
    scene.dispose(); engine.dispose();
  });
  it('strains while a shot plays; the shooter shouts when the booth calls the dunk; another body does not', () => {
    const { engine, scene } = stage();
    const a = sinkOf(names), b = sinkOf(names);
    let clip = 'jumper';
    const ha = mountFaceLife(scene, a.sink, { clip: () => clip, gaze: () => null });
    const hb = mountFaceLife(scene, b.sink, { clip: () => 'idle_stand', gaze: () => null });
    step(scene, 10);
    expect(a.at('browDownLeft')).toBeGreaterThan(0.4); expect(a.at('mouthPressLeft')).toBeGreaterThan(0.4);
    expect(b.at('browDownLeft')).toBe(0);
    clip = 'idle_stand';
    expect(faceMoment(scene, 'dunk', 0.8)).toBe(true);
    step(scene, 8);
    expect(ha.playing).toBe('shout'); expect(a.at('jawDrop')).toBeGreaterThan(0.6);
    expect(b.at('jawDrop')).toBe(0);
    step(scene, 40);   // the shout turns into the smile
    expect(a.at('mouthSmileLeft')).toBeGreaterThan(0.4);
    ha.dispose(); hb.dispose();
    expect(faceMoment(scene, 'dunk', 1)).toBe(false);   // nobody left on the court
    scene.dispose(); engine.dispose();
  });
});
