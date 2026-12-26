// No video track before mutual consent, and none after it is withdrawn (owner, 2026-12-26).
import { describe, expect, it } from 'vitest';
import { LiveVideoSender } from './videoSender';
import type { VideoConsentEvent } from './videoConsent';

class FakeTrack { stopped = false; stop() { this.stopped = true; } }

function rig(eligible: boolean, opts: { fail?: boolean; manual?: boolean } = {}) {
  const made: FakeTrack[] = [];
  const link: (FakeTrack | null)[] = [];
  const log: string[] = [];
  const waiting: (() => void)[] = [];
  let fails = 0;
  const sender = new LiveVideoSender<FakeTrack>({
    eligible,
    makeTrack: async () => {
      if (opts.manual) await new Promise<void>((r) => waiting.push(r));
      if (opts.fail) return null;
      const t = new FakeTrack();
      const stop = t.stop.bind(t);
      t.stop = () => { log.push('track.stop'); stop(); };
      made.push(t);
      return t;
    },
    setLinkVideo: (t) => { log.push(t ? 'link.set(track)' : 'link.set(null)'); link.push(t); },
    onFail: () => { fails++; },
  });
  const settle = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };
  return { sender, made, link, log, waiting, settle, fails: () => fails };
}
const yes = (who: 'coach' | 'client'): VideoConsentEvent => ({ t: 'choose', who, agree: true });
const no = (who: 'coach' | 'client'): VideoConsentEvent => ({ t: 'choose', who, agree: false });

describe('no video track before mutual consent', () => {
  it('a new session makes no track', async () => {
    const r = rig(true);
    await r.settle();
    expect(r.made).toHaveLength(0);
    expect(r.sender.sending).toBe(false);
    expect(r.link.filter(Boolean)).toHaveLength(0);
  });

  it.each(['client', 'coach'] as const)('only the %s agreeing makes no track', async (who) => {
    const r = rig(true);
    r.sender.apply(yes(who));
    r.sender.apply(yes(who));
    await r.settle();
    expect(r.made).toHaveLength(0);
    expect(r.link.filter(Boolean)).toHaveLength(0);
  });

  it('the track is made when the second person agrees, and only then handed to the link', async () => {
    const r = rig(true);
    r.sender.apply(yes('client'));
    await r.settle();
    expect(r.made).toHaveLength(0);
    r.sender.apply(yes('coach'));
    await r.settle();
    expect(r.made).toHaveLength(1);
    expect(r.link).toEqual([r.made[0]]);
    expect(r.sender.sending).toBe(true);
  });
});

describe('either can withdraw, and video stops immediately', () => {
  it.each([
    ['the client says no', no('client')],
    ['the coach says no', no('coach')],
    ['the coach leaves', { t: 'gone', who: 'coach' } as VideoConsentEvent],
    ['the client reloads', { t: 'gone', who: 'client' } as VideoConsentEvent],
    ['the session ends', { t: 'end' } as VideoConsentEvent],
  ])('%s: the link stops and the track is ended inside the same call', async (_label, event) => {
    const r = rig(true);
    r.sender.apply(yes('client')); r.sender.apply(yes('coach'));
    await r.settle();
    r.log.length = 0;
    r.sender.apply(event);
    // no await: everything below has already happened
    expect(r.log).toEqual(['link.set(null)', 'track.stop']);
    expect(r.made[0].stopped).toBe(true);
    expect(r.sender.sending).toBe(false);
  });

  it('agreeing again makes a NEW track; the stopped one is never reused', async () => {
    const r = rig(true);
    r.sender.apply(yes('client')); r.sender.apply(yes('coach'));
    await r.settle();
    r.sender.apply(no('coach'));
    r.sender.apply(yes('coach'));
    await r.settle();
    expect(r.made).toHaveLength(2);
    expect(r.made[0].stopped).toBe(true);
    expect(r.made[1].stopped).toBe(false);
    expect(r.link[r.link.length - 1]).toBe(r.made[1]);
  });

  it('consent taken back while the camera is still starting: that track is stopped on arrival and never reaches the link', async () => {
    const r = rig(true, { manual: true });
    r.sender.apply(yes('client')); r.sender.apply(yes('coach'));
    await r.settle();
    expect(r.waiting).toHaveLength(1);
    r.sender.apply(no('client'));
    r.waiting[0]();
    await r.settle();
    expect(r.made).toHaveLength(1);
    expect(r.made[0].stopped).toBe(true);
    expect(r.link.filter(Boolean)).toHaveLength(0);
    expect(r.sender.sending).toBe(false);
  });

  it('no, then yes again while the first camera start is still pending: only the newest track is used', async () => {
    const r = rig(true, { manual: true });
    r.sender.apply(yes('client')); r.sender.apply(yes('coach'));
    await r.settle();
    r.sender.apply(no('coach'));
    r.sender.apply(yes('coach'));
    await r.settle();
    expect(r.waiting).toHaveLength(2);
    r.waiting[0](); await r.settle();
    expect(r.link.filter(Boolean)).toHaveLength(0);       // the stale one was refused
    r.waiting[1](); await r.settle();
    expect(r.made[0].stopped).toBe(true);
    expect(r.made[1].stopped).toBe(false);
    expect(r.link.filter(Boolean)).toEqual([r.made[1]]);
  });

  it('after close nothing can start', async () => {
    const r = rig(true);
    r.sender.apply(yes('client')); r.sender.apply(yes('coach'));
    await r.settle();
    r.sender.close();
    expect(r.made[0].stopped).toBe(true);
    r.sender.apply(yes('client')); r.sender.apply(yes('coach'));
    await r.settle();
    expect(r.made).toHaveLength(1);
    expect(r.sender.sending).toBe(false);
  });

  it('a camera that gives no track says so and sends nothing', async () => {
    const r = rig(true, { fail: true });
    r.sender.apply(yes('client')); r.sender.apply(yes('coach'));
    await r.settle();
    expect(r.fails()).toBe(1);
    expect(r.link.filter(Boolean)).toHaveLength(0);
  });
});

describe('under 18 or unknown age can never enable video', () => {
  it('2,000 random event sequences: the camera is never asked for a track', async () => {
    const r = rig(false);
    const events: VideoConsentEvent[] = [yes('client'), yes('coach'), no('client'), no('coach'), { t: 'gone', who: 'coach' }, { t: 'gone', who: 'client' }];
    let seed = 20261226;
    const next = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed; };
    for (let i = 0; i < 2000; i++) {
      for (let j = 0; j < 8; j++) r.sender.apply(events[next() % events.length]);
      r.sender.apply(yes('client')); r.sender.apply(yes('coach'));
    }
    await r.settle();
    expect(r.made).toHaveLength(0);
    expect(r.link.filter(Boolean)).toHaveLength(0);
    expect(r.sender.sending).toBe(false);
    expect(r.sender.state).toEqual({ eligible: false, client: false, coach: false });
  });
});

describe('at every step, a track is on the link only while both agree', () => {
  it('2,000 random sequences on an eligible session', async () => {
    const events: VideoConsentEvent[] = [yes('client'), yes('coach'), no('client'), no('coach'), { t: 'gone', who: 'coach' }, { t: 'gone', who: 'client' }];
    let seed = 7;
    const next = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed; };
    const r = rig(true);
    for (let i = 0; i < 2000; i++) {
      const s = r.sender.apply(events[next() % events.length]);
      // a withdrawal is seen with no await at all
      if (!(s.client && s.coach)) expect(r.sender.sending).toBe(false);
      await r.settle();
      expect(r.sender.sending).toBe(s.client && s.coach);
      const live = r.made.filter((t) => !t.stopped);
      expect(live.length).toBe(s.client && s.coach ? 1 : 0);
    }
  });
});
