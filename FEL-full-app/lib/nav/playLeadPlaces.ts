// The places a Play tile can show: every game on the shelf, plus the Story door and the city. Names, venues and colours
// are the ones the shelf already uses (lib/game-data.ts, lib/mode-menu.ts): no new words.
import { MODE_INFO } from '@/lib/game-data';
import { modeMenuMetaFor } from '@/lib/mode-menu';
import { shelvedModes } from '@/lib/nav/families';
import { DOORS, storyDoorHref } from '@/lib/nav/doors';
import { roomOpen } from '@/lib/nav/rooms';
import { CITY_ROUTE } from '@/lib/adventure/city/cityLinks';
import { COLOR } from '@/lib/design/tokens';
import type { LeadTile } from './playLead';

export function leadPlaces(opts: { city: boolean; cityLabel: string }): LeadTile[] {
  const info = MODE_INFO as Record<string, { name?: string; venue?: string; href?: string } | undefined>;
  const out: LeadTile[] = [];
  for (const key of shelvedModes()) {
    const m = info[key];
    if (!m?.href || !m.name || !roomOpen(m.href)) continue;
    out.push({ id: key, href: m.href, label: m.name, line: m.venue ?? '', color: modeMenuMetaFor(key).color });
  }
  const story = DOORS.find((d) => d.label === 'Story');
  if (story) out.push({ id: 'story', href: storyDoorHref(), label: story.label, line: '', color: COLOR.violet });
  if (opts.city) out.push({ id: 'city', href: CITY_ROUTE, label: opts.cityLabel, line: '', color: COLOR.cyan });
  return out;
}
