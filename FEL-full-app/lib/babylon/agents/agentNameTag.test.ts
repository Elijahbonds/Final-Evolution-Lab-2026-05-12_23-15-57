import { describe, expect, it } from 'vitest';
import { AGENT_DISPLAY_NAMES, ageLabel, displayNameOf } from '@/lib/agents/agentDisplayNames';
import { FLEET } from '@/lib/agents/fleet';
import { TAG_H, TAG_REF_M, TAG_SCALE_MAX, TAG_W, nameTagScale, nameTagScreenShare } from './agentNameTag';

describe('the name tags', () => {
  it('shows the full real name where the roster is short', () => {
    expect(displayNameOf({ id: 'lead', name: 'Lead' })).toBe('Lead Assistant');
    expect(displayNameOf({ id: 'cyber-security', name: 'Cyber Security' })).toBe('Cyber Security');
  });

  it('keeps the roster name for an agent with no full name mapped, and for a lane worker', () => {
    expect(displayNameOf({ id: 'builder', name: 'Builder' })).toBe('Builder');
    expect(displayNameOf({ id: 'lane:hoops-body', name: 'hoops-body' })).toBe('hoops-body');
  });

  it('maps only ids the roster has, and never renames an id', () => {
    const ids = new Set(FLEET.map((a) => a.id));
    for (const id of Object.keys(AGENT_DISPLAY_NAMES)) expect(ids.has(id)).toBe(true);
    expect(FLEET.find((a) => a.id === 'lead')?.name).toBe('Lead');
  });

  it('never shows an empty name for any roster agent', () => {
    for (const def of FLEET) expect(displayNameOf(def).trim().length).toBeGreaterThan(0);
  });

  it('writes the age of the newest commit for the corner', () => {
    const now = Date.parse('2026-12-28T12:00:00Z');
    expect(ageLabel(now - 20_000, now)).toBe('now');
    expect(ageLabel(now - 12 * 60_000, now)).toBe('12m');
    expect(ageLabel(now - 3 * 3_600_000, now)).toBe('3h');
    expect(ageLabel(now - 50 * 3_600_000, now)).toBe('2d');
    expect(ageLabel(now + 60_000, now)).toBe('now');
  });

  it('leaves the corner blank when git has not seen the agent', () => {
    expect(ageLabel(undefined, Date.now())).toBe('');
    expect(ageLabel(Number.NaN, Date.now())).toBe('');
  });
});

describe('the name tags read from the raised camera', () => {
  it('is larger than the old plate at the reference distance', () => {
    expect(TAG_W).toBeGreaterThan(2.2);
    expect(TAG_H).toBeGreaterThan(0.55);
    expect(nameTagScale(TAG_REF_M)).toBe(1);
  });

  it('grows with distance so it keeps its size on screen', () => {
    expect(nameTagScale(TAG_REF_M * 1.5)).toBeCloseTo(1.5, 5);
    expect(nameTagScreenShare(TAG_REF_M * 1.25)).toBeCloseTo(1, 5);
    expect(nameTagScreenShare(TAG_REF_M)).toBeCloseTo(1, 5);
  });

  it('never shrinks below the reference size, and stops growing at the ceiling', () => {
    expect(nameTagScale(3)).toBe(1);
    expect(nameTagScale(1000)).toBe(TAG_SCALE_MAX);
    expect(nameTagScale(Number.NaN)).toBe(1);
  });
});
