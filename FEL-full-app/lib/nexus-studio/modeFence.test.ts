// finish-p10 (NEX-07, roadmap §2.6 "Fenced"): THE NETWORK FENCE. A Studio-made mode is practice only: no XP, no currency, no score
// submission, no reward (owner 2026-10-20, NEXUS). The wiring test reads the imports; this one RUNS it. Every network door a browser
// or a server has is replaced with a recorder, then every offline draft is sanitised, compiled, applied to a project as one command,
// and played to its end by the scripted bot (start, every shot, every rule, the end and the result). The recorder must hear nothing
// at all — and so, in particular, nothing to /api/sessions, /api/arena/*, /api/wallet* or a score route.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { compileAiModeEdits, sanitizeAiModeEdits } from './aiModeEdits';
import { playWithBot } from './modeBot';
import { createStack, execute } from './commands';
import { newProject, newVenue } from './doc';
import { MODE_DESCRIPTIONS, OFFLINE_DRAFTS } from '@/tests/helpers/aiMode';

/** The routes a Studio mode must never reach (the roadmap's list), as patterns over a request's URL. */
const NEVER = [/\/api\/sessions\b/, /\/api\/arena\//, /\/api\/(?:v1\/)?wallet/, /score/i, /reward|\/xp\b|ladder|prq/i];

const heard: string[] = [];
function installRecorders() {
  const record = (kind: string) => (...args: unknown[]) => { heard.push(`${kind} ${String(args[0] instanceof Request ? args[0].url : args[0])}`); throw new Error(`network: ${kind}`); };
  vi.stubGlobal('fetch', vi.fn(async (...a: unknown[]) => record('fetch')(...a)));   // a refused fetch rejects, as the real one does
  vi.stubGlobal('XMLHttpRequest', class { open(m: string, u: string) { heard.push(`xhr ${m} ${u}`); } send() { heard.push('xhr send'); } setRequestHeader() { /* noop */ } });
  vi.stubGlobal('WebSocket', vi.fn(record('websocket')));
  vi.stubGlobal('EventSource', vi.fn(record('eventsource')));
  vi.stubGlobal('navigator', { sendBeacon: vi.fn(record('beacon')) });
}

beforeEach(() => { heard.length = 0; installRecorders(); });
afterEach(() => { vi.unstubAllGlobals(); });

describe('a Studio-made mode, drafted, applied and played to its end, makes no request at all', () => {
  it('the recorders hear a request when one is made (the control)', async () => {
    await expect(fetch('/api/sessions', { method: 'POST' })).rejects.toThrow(/network/);
    expect(() => (navigator as unknown as { sendBeacon(u: string): void }).sendBeacon('/api/arena/finish')).toThrow(/network/);
    expect(heard).toEqual(['fetch /api/sessions', 'beacon /api/arena/finish']);
    expect(heard.filter((h) => NEVER.some((re) => re.test(h)))).toHaveLength(2);
  });

  it('all ten offline drafts: sanitise → one command → the bot plays each to its end, on two seeds; zero requests', () => {
    let project = newProject('P', newVenue('Court', { spec: 'tennis', target: 'tiebreak' }));
    let played = 0;
    MODE_DESCRIPTIONS.forEach((description, i) => {
      const { edits } = sanitizeAiModeEdits(OFFLINE_DRAFTS[i]);
      const compiled = compileAiModeEdits({ activeVenueId: project.activeVenueId }, edits, description);
      if (!compiled) return;   // draft 9 is the control that has nothing in the vocabulary
      project = execute(createStack(project), compiled.cmd).doc;
      for (const seed of [7, 8]) {
        const run = playWithBot(compiled.def, seed);
        expect(run.result.practice).toBe(true);
        expect(run.result.rewards).toBe('none');
        played++;
      }
    });
    expect(played).toBe(18);
    expect(heard).toEqual([]);
  });
});
