import { afterEach, describe, expect, it, vi } from 'vitest';

const owner = vi.hoisted(() => ({ allowed: true }));
// The mock has to carry every export the owner page reads, not just the gate: a factory mock replaces the whole
// module, so a missing name throws when the page calls it. The page also reads the yard's four feature switches and
// the office's displays switch, all of which default off in a real build — () => false is what "unset" means here.
// They are deliberately NOT what this file is testing: its subject is the doorway flag, which stays exact-'1' below.
vi.mock('@/lib/agents/yardAccess', () => ({
  requireYardOwner: async () => owner.allowed,
  isYardInteractEnabled: () => false,
  isYardLogEnabled: () => false,
  isYardFreshnessEnabled: () => false,
  isYardKeysEnabled: () => false,
  isOfficeScreensEnabled: () => false,
}));
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NEXT_NOT_FOUND'); } }));
vi.mock('@/app/owner/agent-yard/loader', () => ({ AgentYardLoader: () => null }));

import AgentYardPage from '@/app/owner/agent-yard/page';
import {
  AGENT_OFFICE_DOOR_SPOT, OFFICE_FROM_MAX, OFFICE_SPOT_MAX, agentOfficeDoorEnvOn, agentOfficeDoorOn, cameFromWorld,
  officeEntryHref, officeExitHref, officeLinkQuery,
} from './agentOfficeDoor';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  owner.allowed = true;
});

const serverPage = async () => {
  const el = await AgentYardPage() as { props: { doorEnabled?: boolean } };
  return el.props.doorEnabled;
};

describe('the doorway switch is the server flag alone', () => {
  it('cannot be turned on by the old address parameter', () => {
    for (const search of ['?world.agentOfficeDoor=1', '?world.agentOfficeDoor=100', '?world.agentOfficeDoor=true']) {
      vi.stubGlobal('window', { location: { search } });
      expect(agentOfficeDoorOn()).toBe(false);
      expect(agentOfficeDoorOn({ enabled: false })).toBe(false);
      // leftovers from the old override, as an older caller might still pass them
      const legacy = { search, knob: 1, env: { AGENT_OFFICE_DOOR_ENABLED: '1' } } as unknown as { enabled?: boolean };
      expect(agentOfficeDoorOn(legacy)).toBe(false);
    }
  });

  it('opens only when the server passes true', () => {
    expect(agentOfficeDoorOn({ enabled: true })).toBe(true);
    for (const v of [undefined, false, 'true', '1', 1, null]) {
      expect(agentOfficeDoorOn({ enabled: v } as unknown as { enabled?: boolean })).toBe(false);
    }
  });

  it('reads the server flag as an exact match and fails closed', () => {
    expect(agentOfficeDoorEnvOn({ AGENT_OFFICE_DOOR_ENABLED: '1' })).toBe(true);
    for (const v of [undefined, '', '0', 'true', 'TRUE', 'yes', 'on', ' 1', '1 ', '01', '1.0', '2']) {
      expect(agentOfficeDoorEnvOn({ AGENT_OFFICE_DOOR_ENABLED: v })).toBe(false);
    }
    expect(agentOfficeDoorEnvOn({})).toBe(false);
    const broken = new Proxy({}, { get() { throw new Error('unreadable'); } }) as Record<string, string | undefined>;
    expect(agentOfficeDoorEnvOn(broken)).toBe(false);
  });

  it('passes the server flag down from the owner page, exact match only', async () => {
    vi.stubEnv('AGENT_OFFICE_DOOR_ENABLED', '1');
    expect(await serverPage()).toBe(true);
    for (const v of ['', '0', 'true', ' 1', '1 ']) {
      vi.stubEnv('AGENT_OFFICE_DOOR_ENABLED', v);
      expect(await serverPage()).toBe(false);
    }
    const before = process.env.AGENT_OFFICE_DOOR_ENABLED;
    delete process.env.AGENT_OFFICE_DOOR_ENABLED;
    try {
      expect(await serverPage()).toBe(false);
    } finally {
      if (before !== undefined) process.env.AGENT_OFFICE_DOOR_ENABLED = before;
    }
  });

  it('still refuses anyone who is not the owner, even with the flag on', async () => {
    owner.allowed = false;
    vi.stubEnv('AGENT_OFFICE_DOOR_ENABLED', '1');
    await expect(AgentYardPage()).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('writes no switch into either doorway link', () => {
    for (const href of [officeEntryHref(), officeExitHref()]) {
      const q = new URL(href, 'http://local').searchParams;
      expect([...q.keys()].sort()).toEqual(['from', 'spot']);
      expect(href).not.toContain('agentOfficeDoor');
    }
  });
});

describe('the doorway link values', () => {
  it('accepts the links the doorway writes', () => {
    expect(officeLinkQuery(new URL(officeEntryHref(), 'http://local').search)).toEqual({ from: 'world', spot: AGENT_OFFICE_DOOR_SPOT });
    expect(officeLinkQuery(new URL(officeExitHref(), 'http://local').search)).toEqual({ from: 'agent-office', spot: AGENT_OFFICE_DOOR_SPOT });
  });

  it('refuses overlong, repeated or unknown values', () => {
    expect(cameFromWorld('?from=' + 'w'.repeat(OFFICE_FROM_MAX + 1))).toBe(false);
    expect(cameFromWorld('?from=world&spot=' + 'a'.repeat(OFFICE_SPOT_MAX + 1))).toBe(false);
    expect(cameFromWorld('?from=world&spot=somewhere-else')).toBe(false);
    expect(cameFromWorld('?from=world&spot=')).toBe(false);
    expect(cameFromWorld('?from=world&from=world')).toBe(false);
    expect(cameFromWorld('?from=world&spot=agent-office-door&spot=agent-office-door')).toBe(false);
    expect(cameFromWorld('?from=https://example.com')).toBe(false);
  });

  it('writes only the allowed spot into generated links', () => {
    for (const build of [officeEntryHref, officeExitHref]) {
      const q = new URL(build('somewhere-else'), 'http://local').searchParams;
      expect(q.get('spot')).toBe(AGENT_OFFICE_DOOR_SPOT);
    }
  });
});
