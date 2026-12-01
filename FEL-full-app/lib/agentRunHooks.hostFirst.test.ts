// SHIP-FIX-1 F3 (Cyber SHIP-2026-11-30, /workspace/fel-cyber/SHIP-2026-11-30-PR-REVIEW.md): lib/agentRunHooks checks the HOST
// first. In production on a page that is not on a loopback host, setAgentRunHooksAllowed(true) is refused before the gate flag
// is set, so `?agent=1` on the deployed domain never opens agentRunHooksAllowed() / devOrAgentHooks() (window.__ARENA__,
// __NEXUS_AGENT__). On localhost it opens exactly as before, and next dev is always open. And /play/arena no longer flips the
// gate from its URL. New file; no existing test is edited.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const host = (hostname: string, search = '?agent=1') => vi.stubGlobal('window', { location: { hostname, search } });

describe('SHIP-FIX-1 F3: the host first', () => {
  beforeEach(() => { vi.resetModules(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  for (const deployed of ['final-evolution-lab.web.app', 'finalevolutionlab.com', 'www.finalevolutionlab.com', 'localhost.evil.example', '127.0.0.1.nip.io']) {
    it(`production on ${deployed} with ?agent=1: the hooks stay off, and no installer runs`, async () => {
      vi.stubEnv('NODE_ENV', 'production');
      host(deployed);
      const m = await import('./agentRunHooks');
      const on = vi.fn();
      m.registerProdHookSync(on, vi.fn());
      m.setAgentRunHooksAllowed(true);
      expect(m.agentRunHooksAllowed()).toBe(false);
      expect(m.devOrAgentHooks()).toBe(false);
      expect(on).not.toHaveBeenCalled();
    });
  }

  for (const loop of ['localhost', '127.0.0.1', 'app.localhost', '[::1]']) {
    it(`production on ${loop}: allowed as before (the flag opens and the installers run)`, async () => {
      vi.stubEnv('NODE_ENV', 'production');
      host(loop);
      const m = await import('./agentRunHooks');
      const on = vi.fn();
      const off = vi.fn();
      m.registerProdHookSync(on, off);
      m.setAgentRunHooksAllowed(true);
      expect(m.agentRunHooksAllowed()).toBe(true);
      expect(m.devOrAgentHooks()).toBe(true);
      expect(on).toHaveBeenCalledTimes(1);
      m.setAgentRunHooksAllowed(false);
      expect(m.agentRunHooksAllowed()).toBe(false);
      expect(off).toHaveBeenCalledTimes(1);
    });
  }

  it('turning off is never gated: on a deployed host, false keeps it closed', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    host('final-evolution-lab.web.app');
    const m = await import('./agentRunHooks');
    m.setAgentRunHooksAllowed(false);
    expect(m.agentRunHooksAllowed()).toBe(false);
  });

  it('next dev: open on any host, as before', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    host('final-evolution-lab.web.app');
    const m = await import('./agentRunHooks');
    m.setAgentRunHooksAllowed(true);
    expect(m.agentRunHooksAllowed()).toBe(true);
  });
});

describe('SHIP-FIX-1 F3: /play/arena does not flip the gate from its URL', () => {
  it('app/play/arena/stage.tsx never calls setAgentRunHooksAllowed', () => {
    const src = readFileSync(join(process.cwd(), 'app/play/arena/stage.tsx'), 'utf8');
    expect(src).not.toMatch(/setAgentRunHooksAllowed\s*\(/);
    expect(src).not.toMatch(/get\(\s*['"]agent['"]\s*\)/);
  });
});
