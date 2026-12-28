// qaModes — the gate's mode list, read from the real registry source (quality pass 8, plan Phase 10).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { DUNK_MODE_IDS, isDunkMode, nonDunkModes, parseRegistry } from './qaModes';

const SRC = readFileSync('lib/babylon/modes/registry.ts', 'utf8');

describe('qaModes', () => {
  it('reads the registry as it is today: every enabled mode is registered, and both dunk modes are there to be left out', () => {
    const k = parseRegistry(SRC);
    expect(k.registered.length).toBeGreaterThanOrEqual(41);
    expect(k.enabled.length).toBeGreaterThanOrEqual(30);
    for (const id of k.enabled) expect(k.registered, id).toContain(id);
    for (const id of DUNK_MODE_IDS) expect(k.registered, id).toContain(id);
    expect(new Set(k.registered).size).toBe(k.registered.length);
  });

  it('the gate covers every mode but the dunk modes', () => {
    const k = parseRegistry(SRC);
    const enabled = nonDunkModes(k);
    expect(enabled).not.toContain('dunk'); expect(enabled).not.toContain('dunkduel');
    expect(enabled.length).toBe(k.enabled.length - k.enabled.filter(isDunkMode).length);
    expect(enabled).toEqual(expect.arrayContaining(['onevone', 'threevthree', 'karate', 'tennis']));
    const all = nonDunkModes(k, 'registered');
    expect(all).toEqual(expect.arrayContaining(['city', 'sanctuary', 'venice_hub', 'adventure']));   // places, not in the enabled set
    expect(all.length).toBe(k.registered.length - 2);
  });

  it('a registry it cannot read is an error, never an empty gate', () => {
    expect(() => parseRegistry('export const NOTHING = {};')).toThrow(/MODES/);
    expect(() => parseRegistry('export const MODES: R = {\n  a: AMode,\n};')).toThrow(/ENABLED_BABYLON_MODES/);
    expect(() => parseRegistry('export const MODES: R = {\n};\nexport const ENABLED_BABYLON_MODES = new Set<string>([]);')).toThrow(/empty/);
  });
});
