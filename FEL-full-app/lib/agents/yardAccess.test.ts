import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * THE GATE, MEASURED. The static fences in scripts/agent-yard-tests.ts check that the gate is CALLED; these check
 * what it ANSWERS. Both matter: a gate wired in correctly and wrong inside is still an open door, and this one
 * stands in front of branch names, commit subjects and lane state in a real build.
 *
 * Every case that is not "on, and an admin" must come back false.
 */
const requireAdmin = vi.hoisted(() => vi.fn());
vi.mock('@/lib/admin/requireAdmin', () => ({ requireAdmin }));

const load = async () => (await import('./yardAccess')).requireYardOwner;

beforeEach(() => { vi.resetModules(); requireAdmin.mockReset(); });
afterEach(() => { vi.unstubAllEnvs(); });

const ADMIN = { role: 'admin' };

describe('who may see the agent yard', () => {
  it('a local `next dev` server is the owner\u2019s own machine, so it is let through', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    requireAdmin.mockResolvedValue(null);           // no session at all
    expect(await (await load())()).toBe(true);
  });

  it('in a real build the flag is off unless set, and off means nobody \u2014 not even an admin', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('AGENT_YARD_ENABLED', '');
    requireAdmin.mockResolvedValue(ADMIN);
    expect(await (await load())()).toBe(false);
  });

  it('the flag alone is not enough: on, with no session, is still refused', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('AGENT_YARD_ENABLED', '1');
    requireAdmin.mockResolvedValue(null);
    expect(await (await load())()).toBe(false);
  });

  it('the flag plus an admin is the only way in', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('AGENT_YARD_ENABLED', 'true');
    requireAdmin.mockResolvedValue(ADMIN);
    expect(await (await load())()).toBe(true);
  });

  it('a non-admin never gets in, however the flag is written', async () => {
    for (const on of ['1', 'true', 'on', 'yes', 'TRUE', ' On ']) {
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('AGENT_YARD_ENABLED', on);
      requireAdmin.mockResolvedValue(null);        // requireAdmin returns null for player, coach and owner roles
      expect(await (await load())(), on).toBe(false);
      vi.resetModules();
    }
  });

  it('a flag value that is not an explicit yes is off \u2014 no truthy-string accidents', async () => {
    for (const off of ['', ' ', '0', 'false', 'off', 'no', 'maybe', 'enabled', 'AGENT_YARD_ENABLED']) {
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('AGENT_YARD_ENABLED', off);
      requireAdmin.mockResolvedValue(ADMIN);
      expect(await (await load())(), JSON.stringify(off)).toBe(false);
      vi.resetModules();
    }
  });

  it('an unset flag is off, not a crash', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    requireAdmin.mockResolvedValue(ADMIN);
    expect(await (await load())()).toBe(false);
  });
});
