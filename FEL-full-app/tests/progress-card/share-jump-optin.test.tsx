// SHARE-JUMP-OPTIN-1 (owner 2026-11-09: "keep it behind a separate Show my jump tick, off by default").
// Proven, on the picture itself (the element tree next/og draws) and through the real share route:
//   · by default no JUMP tile and no inches line is drawn, and the top line does not count the jump;
//   · with "Show my jump" ticked by a verified adult, the jump is drawn;
//   · the jump_numbers opt-in (numbers saved to the account) with the tick off does NOT draw it;
//   · a teen's or unknown-age card never draws it, whatever the request asks;
//   · the name tick does not turn the jump on.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isValidElement, type ReactNode } from 'react';
import type { ProfileRows } from '@/lib/profile-v2/assemble';
import { READ_CAP } from '@/lib/profile-v2/load';
import { buildProgressCard } from '@/lib/progress-card/card';
import { adultTwoWeeks, teenActive, NOW } from '@/tests/helpers/progressCardRows';

const h = vi.hoisted(() => ({ user: 'u1' as string | null, rows: null as unknown, drawn: [] as { card: any; opts: any; el: any }[] }));

vi.mock('next-auth', () => ({ getServerSession: vi.fn(async () => (h.user ? { user: { id: h.user } } : null)) }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/db', () => ({ prisma: {} }));
vi.mock('@/lib/profile-v2/load', async (orig) => ({
  ...(await orig<typeof import('@/lib/profile-v2/load')>()),
  readProfileRows: vi.fn(async () => h.rows),
}));
vi.mock('@/lib/progress-card/image', async (orig) => {
  const real = await orig<typeof import('@/lib/progress-card/image')>();
  return {
    ...real,
    ProgressCardImage: (p: { card: any; opts: any }) => { const el = real.ProgressCardImage(p); h.drawn.push({ ...p, el }); return el; },
  };
});

import { GET } from '@/app/api/v1/progress-card/image/route';
import { ProgressCardImage, cardForImage, jumpOnImage, type ImageOptions } from '@/lib/progress-card/image';
import { resetRateLimitMemory } from '@/lib/rate-limit';

/** Every string the tree draws, calling function components the way the renderer does. */
function textOf(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join(' ');
  if (isValidElement(node)) {
    const { type, props } = node as { type: unknown; props: { children?: ReactNode } };
    if (typeof type === 'function') return textOf((type as (p: unknown) => ReactNode)(props));
    return textOf(props.children);
  }
  return '';
}
const card = (rows: ProfileRows) => buildProgressCard('me', rows, NOW, READ_CAP.played);
const drawn = (rows: ProfileRows, opts: ImageOptions) => textOf(ProgressCardImage({ card: card(rows), opts }));
const JUMP_LINE = /\bin vs last week/;   // the jump tile's inches line ("↑ +1.6 in vs last week")

async function get(q = '') {
  const res = await GET(new Request(`http://localhost/api/v1/progress-card/image${q}`));
  await res.arrayBuffer();   // next/og draws as the body is read
  return res;
}

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(NOW); h.user = 'u1'; h.rows = adultTwoWeeks(); h.drawn = []; resetRateLimitMemory(); });
afterEach(() => { vi.useRealTimers(); });

describe('the share image: Show my jump (off by default)', () => {
  it('the fixture really has jump numbers saved (jump_numbers opt-in) and an inches line to hide', () => {
    expect(adultTwoWeeks().optIn).toMatchObject({ scope: 'jump_numbers', granted: true });
    const jump = card(adultTwoWeeks()).metrics.find((t) => t.key === 'jump')!;
    expect(jump.value).not.toBeNull();
    expect(jump.vsLine).toMatch(JUMP_LINE);
  });

  it('by default (the route, no tick) no JUMP tile and no inches line are drawn, and the top line does not count it', async () => {
    const res = await get();
    expect(res.status).toBe(200);
    expect(h.drawn[0].opts).toMatchObject({ showJump: false });
    const t = textOf(h.drawn[0].el);
    expect(t).not.toContain('JUMP');
    expect(t).not.toMatch(JUMP_LINE);
    expect(t).not.toContain('+1.6 in');
    expect(t).toContain('Better on 2 of 4 against last week.');   // form, days played, two modes: the jump is not counted
    expect(t).toContain('FORM');   // the rest of the card is still drawn
  });

  it('Show my jump ticked by a verified adult: the jump is drawn', async () => {
    await get('?jump=1');
    const t = textOf(h.drawn[0].el);
    expect(t).toContain('JUMP');
    expect(t).toContain('↑ +1.6 in vs last week');
    expect(t).toContain('Better on 3 of 5 against last week.');
    expect(drawn(adultTwoWeeks(), { showName: false, showJump: true })).toContain('↑ +1.6 in vs last week');
  });

  it('jump_numbers opt-in ON but Show my jump OFF: the jump is not drawn', async () => {
    for (const q of ['?jump=0', '?jump=true', '?jump=', '?name=1']) {
      h.drawn = [];
      await get(q);
      const t = textOf(h.drawn[0].el);
      expect(t, q).not.toContain('JUMP');
      expect(t, q).not.toMatch(JUMP_LINE);
    }
    const t = drawn(adultTwoWeeks(), { showName: true, showJump: false });
    expect(t).toContain('JORDAN RIG · MY WEEK');   // the name tick is its own tick
    expect(t).not.toContain('JUMP');
    expect(t).not.toMatch(JUMP_LINE);
  });

  it('a teen or an unknown birth year never gets the jump, even when the request asks', async () => {
    h.rows = teenActive();
    await get('?jump=1&name=1');
    expect(textOf(h.drawn[0].el)).not.toContain('JUMP');
    expect(jumpOnImage(h.drawn[0].card, h.drawn[0].opts)).toBe(false);

    const rows = adultTwoWeeks() as ProfileRows;
    rows.user = { ...rows.user!, dobYear: null };
    h.rows = rows; h.drawn = [];
    await get('?jump=1');
    expect(textOf(h.drawn[0].el)).not.toContain('JUMP');
    expect(textOf(h.drawn[0].el)).not.toMatch(JUMP_LINE);
  });

  it('the gate is checked on the server: jumpOnImage needs the tick AND a verified adult', () => {
    const adult = { minorOrUnknown: false };
    const minor = { minorOrUnknown: true };
    expect(jumpOnImage(adult, { showName: false, showJump: false })).toBe(false);
    expect(jumpOnImage(adult, { showName: true, showJump: false })).toBe(false);
    expect(jumpOnImage(adult, { showName: false, showJump: true })).toBe(true);
    expect(jumpOnImage(minor, { showName: true, showJump: true })).toBe(false);
  });

  // F1 (Cyber review 2026-11-09): showJump is required and fail-closed — a caller that leaves it out draws no jump.
  it('showJump left out: no jump for an adult and none for a minor (fail-closed, no legacy default)', () => {
    const adult = { minorOrUnknown: false };
    const minor = { minorOrUnknown: true };
    expect(jumpOnImage(adult, { showName: false } as ImageOptions)).toBe(false);
    expect(jumpOnImage(minor, { showName: true } as ImageOptions)).toBe(false);
    for (const odd of [1, 'true', '1', null]) {   // only the boolean true is a tick
      expect(jumpOnImage(adult, { showName: false, showJump: odd } as unknown as ImageOptions)).toBe(false);
    }

    const adultText = drawn(adultTwoWeeks(), { showName: true } as ImageOptions);
    expect(adultText).toContain('JORDAN RIG · MY WEEK');
    expect(adultText).not.toContain('JUMP');
    expect(adultText).not.toMatch(JUMP_LINE);
    expect(adultText).toContain('Better on 2 of 4 against last week.');
    const teenText = drawn(teenActive(), { showName: true } as ImageOptions);
    expect(teenText).not.toContain('JUMP');
    expect(teenText).not.toMatch(JUMP_LINE);
  });

  // C3 (Cyber nit): what the route DRAWS, not the input card's headline (image-route.test.tsx:56 reads the input card).
  it('through the route, the drawn card says 2 of 4 and has no jump tile; with the tick it says 3 of 5', async () => {
    await get();
    const off = cardForImage(h.drawn[0].card, h.drawn[0].opts);
    expect(off.headline).toBe('Better on 2 of 4 against last week.');
    expect(off.metrics.map((t) => t.key)).not.toContain('jump');
    expect(textOf(h.drawn[0].el)).toContain('Better on 2 of 4 against last week.');

    h.drawn = [];
    await get('?jump=1');
    const on = cardForImage(h.drawn[0].card, h.drawn[0].opts);
    expect(on.headline).toBe('Better on 3 of 5 against last week.');
    expect(on.metrics.map((t) => t.key)).toContain('jump');
  });
});
