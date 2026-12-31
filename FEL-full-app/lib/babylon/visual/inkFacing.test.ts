import { describe, expect, it } from 'vitest';
import { ShaderStore } from '@babylonjs/core';
import '@babylonjs/core/Shaders/outline.vertex';
import { setRunningMode } from '../core/runningMode';
import { INK_FACING, installInkHeadMask, patchOutlineSource } from './AnimeInk';

describe('the ink line swells at the body\'s edge, not toward you', () => {
  it('Babylon\'s own outline shader takes the rule: a renamed line would bring the red eye sockets back', () => {
    installInkHeadMask(); const src = (ShaderStore.ShadersStore as Record<string, string>).outlineVertexShader;
    expect(src).toContain('vec4 worldPos=finalWorld*vec4(felInkP,1.0);'); expect(src).toContain('mix(offsetPosition,positionUpdated,smoothstep('); expect(src).not.toContain('vec4(offsetPosition,1.0)');
    expect(src.indexOf('#include<bonesVertex>')).toBeLessThan(src.indexOf('felInkN=')); expect(patchOutlineSource(src)).toBe(src); expect(INK_FACING[0]).toBeLessThan(INK_FACING[1]);
  });
  it('a locked mode is handed the line without the rule (Karate Endless "exactly as it is", owner 2026-12-29); the next game has the rule again', () => {
    installInkHeadMask(); const read = (id: string | null): string => { setRunningMode(id); return (ShaderStore.ShadersStore as Record<string, string>).outlineVertexShader; };
    const now = read('onevone'), locked = read('karate'); expect(now).toContain('felInkP'); expect(read('karate-vs')).toBe(now); expect(read(null)).toBe(now);
    expect(locked).toContain('felInkOff'); expect(locked).toContain('vec4 worldPos=finalWorld*vec4(offsetPosition,1.0);'); expect(locked).not.toContain('felInkP');
  });
});
