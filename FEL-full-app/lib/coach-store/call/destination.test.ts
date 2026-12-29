import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bookedCallDestination, BOOKED_LIVE_WORDS } from './destination';
import { parseRoomId } from '@/lib/coach/live/gate';
import { VIDEO_WORDS } from '@/lib/coach/live/videoConsent';

describe('where a booked call opens', () => {
  it('with live sessions off it is the booked call room, as before', () => {
    expect(bookedCallDestination('bk_12345678', false)).toEqual({ kind: 'call' });
    for (const off of [undefined, null, 0, 1, 'true', 'on']) expect(bookedCallDestination('bk_12345678', off as never)).toEqual({ kind: 'call' });
  });
  it('with live sessions on it is the live session for that booking', () => {
    const d = bookedCallDestination('clx0abc123def456', true);
    expect(d).toEqual({ kind: 'live', href: '/coach/live/b_clx0abc123def456' });
    expect(parseRoomId('b_clx0abc123def456')).toEqual({ kind: 'booking', id: 'clx0abc123def456' });
  });
  it('a booking id that cannot name a live room stays in the call room, and is never put in a link', () => {
    for (const bad of ['', 'abc', 'a/b/c/d/e/f', '../../admin', 'id with space', 'x'.repeat(65), 'ok?next=//evil', null, undefined, 42, {}]) {
      expect(bookedCallDestination(bad, true), String(bad)).toEqual({ kind: 'call' });
    }
  });
  it('the link is always under /coach/live/b_', () => {
    for (const id of ['abcdef', 'A-b_c-123', 'x'.repeat(64)]) {
      const d = bookedCallDestination(id, true);
      expect(d.kind).toBe('live');
      if (d.kind === 'live') expect(d.href).toBe(`/coach/live/b_${id}`);
    }
  });
  it('the page says video is off by default in the consent rule\'s own words', () => {
    expect(BOOKED_LIVE_WORDS.lead.endsWith(VIDEO_WORDS.lobby)).toBe(true);
  });
});

describe('the session page', () => {
  const src = readFileSync('app/session/[bookingId]/page.tsx', 'utf8');
  it('is still closed with the coach store off, before anything else', () => {
    expect(src.indexOf('if (!isCoachStoreEnabled()) notFound();')).toBeGreaterThan(-1);
    expect(src.indexOf('if (!isCoachStoreEnabled()) notFound();')).toBeLessThan(src.indexOf('bookedCallDestination('));
  });
  it('asks the one rule where to go, with the live switch', () => {
    expect(src).toContain('bookedCallDestination(params.bookingId, coachLiveEnabled())');
    expect(src).toContain("dest.kind === 'call'");
  });
  it('the live way in keeps the paid booking\'s trouble choices and opens no camera or microphone itself', () => {
    const live = readFileSync('components/coach-store/call/booked-live.tsx', 'utf8');
    expect(live).toContain('<CallTrouble bookingId={bookingId} />');
    expect(live).not.toMatch(/getUserMedia|RTCPeerConnection|getDisplayMedia/);
    const trouble = readFileSync('components/coach-store/call/trouble.tsx', 'utf8');
    expect(trouble).toContain('/connection-failed');
    expect(trouble).not.toMatch(/getUserMedia|RTCPeerConnection|getDisplayMedia/);
  });
});
