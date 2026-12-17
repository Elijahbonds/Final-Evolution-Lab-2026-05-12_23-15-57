// lane/city-c6 (2026-12-16): `?circuit=`, the additive query a city start grid links with (lib/adventure/city/cityEdgesLinks). No
// param = the racing modes exactly as before (the remembered pick, else the first ready course); `?map=` (the picker's own reload)
// and `?course=` still win over it; an unknown name falls back as an unknown `?map=` does.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { COURSE_KEY_PREFIX, readCourse, readyCourses } from './RaceCourse';

function at(search: string, stored: Record<string, string> = {}): void {
  vi.stubGlobal('window', {
    location: { search },
    localStorage: { getItem: (k: string) => stored[k] ?? null, setItem: () => {}, removeItem: () => {} },
  });
}

afterEach(() => { vi.unstubAllGlobals(); });

describe('?circuit= (a city start grid opens its circuit)', () => {
  it('no param: the first ready course, and the remembered pick, exactly as before', () => {
    at('');
    expect(readCourse('kart').id).toBe(readyCourses('kart')[0].id);
    expect(readCourse('aero').id).toBe(readyCourses('aero')[0].id);
    at('', { [`${COURSE_KEY_PREFIX}kart`]: 'harbor-run' });
    expect(readCourse('kart').id).toBe('harbor-run');
    at('?other=1', { [`${COURSE_KEY_PREFIX}kart`]: 'stadium-oval' });
    expect(readCourse('kart').id).toBe('stadium-oval');
  });

  it('?circuit= picks that circuit, over the remembered pick', () => {
    at('?circuit=harbor-run');
    expect(readCourse('kart').id).toBe('harbor-run');
    at('?circuit=orbit-station&from=city&spot=grid.orbit', { [`${COURSE_KEY_PREFIX}kart`]: 'stadium-oval' });
    expect(readCourse('kart').id).toBe('orbit-station');
    at('?circuit=neon-skyline');
    expect(readCourse('aero').id).toBe('neon-skyline');
  });

  it('?map= and ?course= still win; an unknown circuit falls back as before', () => {
    at('?map=stadium-oval&circuit=harbor-run');
    expect(readCourse('kart').id).toBe('stadium-oval');
    at('?course=rooftop-circuit&circuit=harbor-run');
    expect(readCourse('kart').id).toBe('rooftop-circuit');
    at('?circuit=no-such-track', { [`${COURSE_KEY_PREFIX}kart`]: 'stadium-oval' });
    expect(readCourse('kart').id).toBe('stadium-oval');
    at('?circuit=no-such-track');
    expect(readCourse('kart').id).toBe(readyCourses('kart')[0].id);
  });

  it('every circuit a city grid or the Harbor Circuit links is a ready course of its mode', async () => {
    const { EDGES_CARDS } = await import('@/lib/adventure/city/cityEdgesLinks');
    const links = EDGES_CARDS.flatMap((c) => c.opens).filter((o) => /[?&]circuit=/.test(o.href));
    expect(links.length).toBeGreaterThan(0);   // CONTROL: the grids do link circuits
    for (const o of links) {
      const kind = o.href.startsWith('/play/aero-aces') ? 'aero' : 'kart';
      const id = new URL(o.href, 'https://x').searchParams.get('circuit');
      expect(readyCourses(kind).some((c) => c.id === id), o.href).toBe(true);
    }
  });
});
