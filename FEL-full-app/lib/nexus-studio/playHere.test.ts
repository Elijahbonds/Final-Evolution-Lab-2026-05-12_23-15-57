// finish-p9 (docs/NEXUS-STUDIO.md §16): what an edit does to a running round, the flags, the gizmo's touch size, and "never a real
// session" held on the play path's whole import graph.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  forbiddenInStudioPlay, gizmoSize, isStudioPath, livePlan, phase9Flags, RESTART_COPY, STUDIO_PLAY_HERE, STUDIO_TOUCH_GIZMO,
  TOUCH_GIZMO_SCALE, TOUCH_GIZMO_THICKNESS, TOUCH_PAD_R, TOUCH_RING_WIDEN, TOUCH_TIP_AT, TOUCH_UNIFORM_PAD,
} from './playHere';
import { exportVenue, type StudioVenueExport } from './exportVenue';
import { everyKindVenue, placed } from '@/tests/helpers/nexusStudio';

// one venue (instantiate gives each object a fresh id, so two everyKindVenue() calls are two different venues)
const VENUE = everyKindVenue();
const base = (): StudioVenueExport => exportVenue(structuredClone(VENUE));
const edit = (f: (e: StudioVenueExport) => void): StudioVenueExport => { const e = structuredClone(base()); f(e); return e; };

describe('the flags: both off by default (today\'s Studio); ?live=1 turns both on for one page', () => {
  it('reads the knobs (0) and the page flag', () => {
    expect([STUDIO_PLAY_HERE, STUDIO_TOUCH_GIZMO]).toEqual([0, 0]);
    expect(phase9Flags('')).toEqual({ playHere: false, touchGizmo: false });
    expect(phase9Flags(null)).toEqual({ playHere: false, touchGizmo: false });
    expect(phase9Flags('?live=0')).toEqual({ playHere: false, touchGizmo: false });
    expect(phase9Flags('?live=1')).toEqual({ playHere: true, touchGizmo: true });
  });
  it('the gizmo is touch-sized only with the knob on AND a touch screen', () => {
    const today = { scaleRatio: 1, thickness: 2, planar: false, padR: 0, tipAt: 0, ringWiden: 1, uniformPad: 0 };
    expect(gizmoSize({ touchGizmo: false, touch: true })).toEqual(today);
    expect(gizmoSize({ touchGizmo: true, touch: false })).toEqual(today);
    expect(gizmoSize({ touchGizmo: true, touch: true })).toEqual({
      scaleRatio: TOUCH_GIZMO_SCALE, thickness: TOUCH_GIZMO_THICKNESS, planar: true, padR: TOUCH_PAD_R, tipAt: TOUCH_TIP_AT, ringWiden: TOUCH_RING_WIDEN, uniformPad: TOUCH_UNIFORM_PAD,
    });
    // the pads sit apart: the centre ball ends before each tip ball starts
    expect(TOUCH_PAD_R).toBeLessThan(TOUCH_TIP_AT - TOUCH_PAD_R);
  });
  it('only /studio may hand a mode an in-memory venue', () => {
    for (const p of ['/studio', '/studio/', '/studio/x']) expect(isStudioPath(p), p).toBe(true);
    for (const p of ['/play/tennis', '/', '', '/studios', '/dev/mode/tiebreak', '/play/shared/abc']) expect(isStudioPath(p), p).toBe(false);
  });
});

describe('livePlan: presentation swaps into the round; what the mode built once restarts it, and says why', () => {
  const lampColour = edit((e) => { e.fixtures[0].color = e.fixtures[0].color === '#ff0000' ? '#00ff00' : '#ff0000'; });
  it('a lamp colour swaps the fixtures layer only, and the round plays on', () => {
    expect(base().fixtures.length).toBeGreaterThan(0);
    expect(livePlan(base(), lampColour)).toEqual({ swap: ['fixtures'], restart: null, later: [] });
  });
  it('each presentation layer swaps on its own', () => {
    expect(livePlan(base(), edit((e) => { e.decals = []; })).swap).toEqual(['decals']);
    expect(livePlan(base(), edit((e) => { e.meshy = []; })).swap).toEqual(['meshy']);
    expect(livePlan(base(), edit((e) => { e.crowd = null; })).swap).toEqual(['crowd']);
    expect(livePlan(base(), edit((e) => { e.weather = e.weather === 'rain' ? 'natural' : 'rain'; })).swap).toEqual(['weather']);
    expect(livePlan(base(), edit((e) => { e.scripts = [{ id: 's1', enabled: true, nodes: [], edges: [] }]; })).swap).toEqual(['scripts']);
    expect(livePlan(base(), edit((e) => { e.subject = [1, 0, 9]; })).swap).toEqual(['fixtures']);
    expect(livePlan(base(), base())).toEqual({ swap: [], restart: null, later: [] });
  });
  it('the mood, the court, the venue look and the cast restart the round', () => {
    expect(livePlan(base(), edit((e) => { e.mood = e.mood === 'nightGame' ? 'goldenHour' : 'nightGame'; })).restart).toBe('mood');
    expect(livePlan(base(), edit((e) => { e.spec = 'volleyball'; })).restart).toBe('court');
    expect(livePlan(base(), edit((e) => { e.target = 'football'; })).restart).toBe('court');
    expect(livePlan(base(), edit((e) => { e.look = { ...e.look, ground: { color: '#123456' } }; })).restart).toBe('look');
    expect(livePlan(base(), edit((e) => { e.kit = []; e.baseDressing = e.baseDressing === 'keep' ? 'none' : 'keep'; })).restart).toBe('look');
    expect(livePlan(base(), edit((e) => { e.glossyFloor = !e.glossyFloor; })).restart).toBe('look');
    expect(livePlan(base(), edit((e) => { e.cast = { player: { name: 'X', identity: {} } } as unknown as StudioVenueExport['cast']; })).restart).toBe('cast');
    // the mood wins over a layer edit made with it: a restart takes everything
    expect(livePlan(base(), edit((e) => { e.mood = e.mood === 'nightGame' ? 'goldenHour' : 'nightGame'; e.decals = []; }))).toMatchObject({ swap: [], restart: 'mood' });
  });
  it('the intro and the replay angles wait for the next round (the intro has already played)', () => {
    expect(livePlan(base(), edit((e) => { e.intro = e.intro === 'walkIn' ? 'none' : 'walkIn'; }))).toEqual({ swap: [], restart: null, later: ['intro'] });
  });
  it('every restart is said in one plain line, with no apostrophe-free requirement broken', () => {
    for (const [why, text] of Object.entries(RESTART_COPY)) { expect(text, why).toMatch(/restarted/); expect(text.length, why).toBeLessThan(120); }
  });
});

describe('never a real session', () => {
  it('the routes it must never reach are recognised, and the Studio\'s own reads are not', () => {
    for (const u of ['/api/sessions', '/api/sessions/result', '/api/sessions?x=1', 'http://h/api/arena/submit-score', '/api/arena', '/api/wallet', '/api/wallet/earn',
      '/api/challenge/ABC/attempt', '/api/signature', '/api/v1/mp/join', '/api/story/complete', '/api/scores/tiebreak', '/api/leaderboard/tiebreak']) expect(forbiddenInStudioPlay(u), u).toBe(true);
    for (const u of ['/api/ai/status', '/api/v1/closet', '/api/feel-panel', '/api/cell/venue', '/models/x.glb', '/api/profile']) expect(forbiddenInStudioPlay(u), u).toBe(false);
  });

  it('the harness writes no creator record for an editor play (editorPlay guards every emit; absent = as before)', () => {
    const h = readFileSync(join(process.cwd(), 'lib/babylon/core/ModeHarness.ts'), 'utf8');
    const emits = [...h.matchAll(/emitCreator\(\{ kind: '(\w+)'/g)].map((m) => m[1]);
    expect(emits.sort()).toEqual(['completion', 'session', 'time']);
    expect(h).toContain("if (opts.editorPlay !== true) emitCreator({ kind: 'session'");
    expect(h).toMatch(/if \(opts\.editorPlay !== true\) \{[^}]*emitCreator\(\{ kind: 'completion'[^}]*\}\);\s*emitCreator\(\{ kind: 'time'/);
    expect(h).toContain('editorPlay?: boolean;');
    // a Studio round's diagnostics are tagged apart from the game's (the owner's perf rows stay the players')
    expect(h).toContain('setDiagMode(opts.editorPlay === true ? `studio:${def.modeId}` : def.modeId);');
  });

  it('the play session posts nothing: no-op sinks, editorPlay, and no module on its import graph names a session, arena, wallet or score route', () => {
    const play = readFileSync(join(process.cwd(), 'lib/nexus-studio/playSession.ts'), 'utf8');
    expect(play).toContain('editorPlay: true');
    expect(play).toContain('resultSink: async () => undefined');
    expect(play).toContain('cardSink: async () => undefined');
    // walk every module the play path can load (static and dynamic imports, relative and '@/'), and read each for a forbidden route
    const root = process.cwd();
    const seen = new Set<string>();
    const hits: string[] = [];
    const resolveSpec = (from: string, spec: string): string | null => {
      const raw = spec.startsWith('@/') ? join(root, spec.slice(2)) : spec.startsWith('.') ? resolve(dirname(from), spec) : null;
      if (!raw) return null;
      for (const c of [raw, `${raw}.ts`, `${raw}.tsx`, join(raw, 'index.ts'), join(raw, 'index.tsx')]) if (existsSync(c) && !c.endsWith('/') && /\.(ts|tsx)$/.test(c)) return c;
      return null;
    };
    const ROUTE = /['"`](\/api\/(?:sessions|arena|wallet|challenge|signature|v1\/mp|story\/complete|prq|leaderboard)[^'"`]*|\/api\/[^'"`]*score[^'"`]*)['"`]/i;
    const walk = (f: string): void => {
      if (seen.has(f)) return; seen.add(f);
      const text = readFileSync(f, 'utf8');
      const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
      const m = code.match(ROUTE);
      if (m) hits.push(`${f.slice(root.length + 1)}: ${m[1]}`);
      for (const im of code.matchAll(/(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)|^import\s+['"]([^'"]+)['"]/gm)) {
        if (/^import\s+type\s/.test(im[0]) || /^export\s+type\s/.test(im[0])) continue;
        const r = resolveSpec(f, im[1] ?? im[2] ?? im[3]);
        if (r && !r.includes('.test.')) walk(r);
      }
    };
    walk(join(root, 'lib/nexus-studio/playSession.ts'));
    walk(join(root, 'components/nexus-studio/play-here.tsx'));
    expect(seen.size).toBeGreaterThan(100);   // the real graph: the harness, the four modes, the look stack
    expect(hits).toEqual([]);
  });
});
