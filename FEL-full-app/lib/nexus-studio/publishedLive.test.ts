// finish-p8: the game's side of live publish. Off (the default) nothing changes: no request, the place lists are the reviewed
// files' arrays themselves. On, the feed's publications come first in every place list, a failure falls back to the reviewed
// JSON, and the splash's one-tap Restore works over a live venue as it does over a committed one.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../babylon/scene/EnvironmentIBL', () => ({ mountEnvironmentIBL: () => () => {} }));

import { PLACE_LOOKS, looksFor } from '../babylon/nexus/placeLooks';
import { exportVenue, type StudioVenueExport } from './exportVenue';
import { LIVE_FEED_URL, loadLiveFeed } from './liveFeed';
import { liveFeedClientOn } from './liveFeedSwitch';
import {
  currentPublishedFiles, liveSourceActive, packPublished, publishedByPlace, publishedFor, resetPublishedMemo, restorePlace, setLivePublished,
} from './published';
import { PUBLISHED_VENUE_FILES } from './published/index';
import { resetStudioVenueCache, studioPickFor } from './runtime';
import { everyKindVenue, placed } from '@/tests/helpers/nexusStudio';

const ROOT = join(__dirname, '..', '..');
const PHONE = { drawCalls: 65, activeMeshes: 58, textureMb: 53, skinnedBodies: 4 };
function cleanExport(name: string, id?: string): StudioVenueExport {
  const v = everyKindVenue();
  v.name = name;
  if (id) v.id = id;
  v.objects = v.objects.filter((o) => o.type !== 'decal');
  v.objects.push(placed('decal:scuff', [-12, 0, 12]));
  return exportVenue(v, null, []);
}
const pub = (name: string, mode = 'tiebreak', id?: string) => JSON.parse(JSON.stringify(packPublished(cleanExport(name, id), mode, PHONE)));
const answer = (status: number, j: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => j }) as unknown as Response;

afterEach(() => { setLivePublished(null); resetPublishedMemo(); resetStudioVenueCache(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('off: exactly as before', () => {
  it('the switch is off unless NEXT_PUBLIC_NEXUS_LIVE_PUBLISH says on', () => {
    vi.stubEnv('NEXT_PUBLIC_NEXUS_LIVE_PUBLISH', '');
    expect(liveFeedClientOn()).toBe(false);
    for (const v of ['0', 'false', 'off', 'no', 'maybe']) { vi.stubEnv('NEXT_PUBLIC_NEXUS_LIVE_PUBLISH', v); expect(liveFeedClientOn(), v).toBe(false); }
    for (const v of ['1', 'true', 'ON', ' yes ']) { vi.stubEnv('NEXT_PUBLIC_NEXUS_LIVE_PUBLISH', v); expect(liveFeedClientOn(), v).toBe(true); }
  });
  it('with no live list the source is the reviewed array itself and every place list is the shipped array', () => {
    expect(liveSourceActive()).toBe(false);
    expect(currentPublishedFiles()).toBe(PUBLISHED_VENUE_FILES);
    for (const mode of Object.keys(PLACE_LOOKS)) expect(looksFor(mode), mode).toBe(PLACE_LOOKS[mode]);
  });
  it('GameShell asks for the feed only when the switch is on, and loads the publication code only then', () => {
    const src = readFileSync(join(ROOT, 'components/games/game-shell.tsx'), 'utf8');
    expect(src).toContain("useState(() => !liveFeedClientOn())");
    expect(src).toContain("import('@/lib/nexus-studio/liveFeed')");
    expect(src).not.toMatch(/from '@\/lib\/nexus-studio\/liveFeed'/);
    expect(src).toContain('profile && liveFeedReady ?');
  });
});

describe('on: the feed first, the reviewed JSON behind it', () => {
  it('the feed answers: its publications lead the mode’s places and are the default; Restore is one tap to home', async () => {
    const fetchFn = vi.fn(async (_url: string, _init?: RequestInit) => answer(200, { live: true, publications: [pub('Live Court')] }));
    expect(await loadLiveFeed(fetchFn as unknown as typeof fetch)).toBe('live');
    expect(fetchFn).toHaveBeenCalledWith(LIVE_FEED_URL, expect.objectContaining({ cache: 'no-store' }));
    const list = looksFor('tiebreak');
    expect(list[0].name).toBe('Live Court');
    expect(list[0].id.startsWith('studio:')).toBe(true);
    expect(list.slice(1)).toEqual(PLACE_LOOKS.tiebreak);
    expect(restorePlace(list, list[0].id)?.id).toBe('home');
    // the full-depth load reads the same list
    const pick = studioPickFor('tiebreak', { search: '' });
    expect(pick?.source).toBe('published');
    expect(pick?.exp.name).toBe('Live Court');
    // another mode is untouched
    expect(looksFor('dance')).toBe(PLACE_LOOKS.dance);
  });
  it('a live publication shadows a reviewed one of the same mode and venue; other reviewed ones stay behind it', () => {
    const committed = [pub('Reviewed', 'tiebreak', 'v-same'), pub('Reviewed Other', 'tiebreak', 'v-other')];
    setLivePublished([pub('Live Same', 'tiebreak', 'v-same')], committed);
    expect(publishedFor('tiebreak').map((p) => p.venue.name)).toEqual(['Live Same', 'Reviewed Other']);
    expect(publishedByPlace('tiebreak', 'studio:v-same')?.venue.name).toBe('Live Same');
  });
  it('an empty live answer means nothing live: the shipped list (plus anything reviewed)', async () => {
    expect(await loadLiveFeed((async () => answer(200, { live: true, publications: [] })) as unknown as typeof fetch)).toBe('live');
    expect(looksFor('tiebreak')).toEqual(PLACE_LOOKS.tiebreak);
  });
  it('every failure falls back to the reviewed JSON, and drops a list an earlier read installed', async () => {
    const fails: Array<[string, typeof fetch]> = [
      ['404 (server switch off)', (async () => answer(404, { error: 'not_found' })) as unknown as typeof fetch],
      ['503 (no table yet)', (async () => answer(503, { live: false })) as unknown as typeof fetch],
      ['not live', (async () => answer(200, { live: false })) as unknown as typeof fetch],
      ['bad JSON', (async () => ({ ok: true, status: 200, json: async () => { throw new Error('x'); } })) as unknown as typeof fetch],
      ['network', (async () => { throw new TypeError('offline'); }) as unknown as typeof fetch],
      ['timeout', (() => new Promise(() => {})) as unknown as typeof fetch],
    ];
    for (const [what, f] of fails) {
      setLivePublished([pub('Stale')]);
      expect(await loadLiveFeed(f, 20), what).toBe('fallback');
      expect(liveSourceActive(), what).toBe(false);
      expect(currentPublishedFiles(), what).toBe(PUBLISHED_VENUE_FILES);
    }
  });
  it('a malformed or gate-failing entry in the feed is skipped in the browser too', async () => {
    const bad = { ...pub('Bad'), phone: { ...PHONE, drawCalls: 9999 } };
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await loadLiveFeed((async () => answer(200, { live: true, publications: [bad, 'nope', pub('Good', 'tiebreak', 'v-good')] })) as unknown as typeof fetch);
    expect(publishedFor('tiebreak').map((p) => p.venue.name)).toEqual(['Good']);
    expect(warn).toHaveBeenCalled();
  });
});
