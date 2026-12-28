// Video in a live session, by agreement (owner, 2026-12-26: "Skeleton and rep count by default, video if both agree").
import { describe, expect, it } from 'vitest';
import {
  initialVideoConsent, videoAgreed, videoChoiceOffered, videoConsentStep, videoStateLine, VIDEO_WORDS,
  type VideoConsent, type VideoConsentEvent,
} from './videoConsent';
import { parseCtl } from './wire';

const run = (s: VideoConsent, events: VideoConsentEvent[]) => events.reduce(videoConsentStep, s);
const yes = (who: 'coach' | 'client'): VideoConsentEvent => ({ t: 'choose', who, agree: true });
const no = (who: 'coach' | 'client'): VideoConsentEvent => ({ t: 'choose', who, agree: false });

describe('the default', () => {
  it('a session starts with video off and nobody agreed', () => {
    const s = initialVideoConsent(true);
    expect(s).toEqual({ eligible: true, client: false, coach: false });
    expect(videoAgreed(s)).toBe(false);
  });
});

describe('both must agree', () => {
  it('one yes is not enough, from either side', () => {
    expect(videoAgreed(run(initialVideoConsent(true), [yes('client')]))).toBe(false);
    expect(videoAgreed(run(initialVideoConsent(true), [yes('coach')]))).toBe(false);
  });

  it('two yeses turn it on, in either order', () => {
    expect(videoAgreed(run(initialVideoConsent(true), [yes('client'), yes('coach')]))).toBe(true);
    expect(videoAgreed(run(initialVideoConsent(true), [yes('coach'), yes('client')]))).toBe(true);
  });

  it('saying yes twice is still one person', () => {
    expect(videoAgreed(run(initialVideoConsent(true), [yes('coach'), yes('coach'), yes('coach')]))).toBe(false);
  });
});

describe('either can take it back', () => {
  it.each(['client', 'coach'] as const)('%s says no: off at once, and the other yes still stands', (who) => {
    const on = run(initialVideoConsent(true), [yes('client'), yes('coach')]);
    const off = videoConsentStep(on, no(who));
    expect(videoAgreed(off)).toBe(false);
    const other = who === 'client' ? 'coach' : 'client';
    expect(off[other]).toBe(true);
    // and it comes back only when that same person says yes again
    expect(videoAgreed(videoConsentStep(off, yes(other)))).toBe(false);
    expect(videoAgreed(videoConsentStep(off, yes(who)))).toBe(true);
  });

  it.each(['client', 'coach'] as const)('%s leaves or reloads: their yes is gone', (who) => {
    const on = run(initialVideoConsent(true), [yes('client'), yes('coach')]);
    const after = videoConsentStep(on, { t: 'gone', who });
    expect(videoAgreed(after)).toBe(false);
    expect(after[who]).toBe(false);
  });

  it('the end of the session clears both', () => {
    const on = run(initialVideoConsent(true), [yes('client'), yes('coach')]);
    expect(videoConsentStep(on, { t: 'end' })).toEqual({ eligible: true, client: false, coach: false });
  });
});

describe('under 18 or unknown age: never', () => {
  it('no sequence of events turns video on when the door said no', () => {
    const events: VideoConsentEvent[] = [yes('client'), yes('coach'), no('client'), no('coach'), { t: 'gone', who: 'client' }, { t: 'gone', who: 'coach' }, { t: 'end' }];
    // every sequence of up to 5 events
    let checked = 0;
    const walk = (s: VideoConsent, depth: number) => {
      expect(videoAgreed(s)).toBe(false);
      expect(s.client || s.coach).toBe(false);
      checked++;
      if (depth === 0) return;
      for (const e of events) walk(videoConsentStep(s, e), depth - 1);
    };
    walk(initialVideoConsent(false), 5);
    expect(checked).toBeGreaterThan(19_000);
  });

  it('a state that was tampered with still reads off, and is put right by the next event', () => {
    const forged: VideoConsent = { eligible: false, client: true, coach: true };
    expect(videoAgreed(forged)).toBe(false);
    expect(videoConsentStep(forged, yes('client'))).toEqual({ eligible: false, client: false, coach: false });
  });

  it('eligible is true only for the boolean true', () => {
    for (const v of [undefined, null, 1, 'true', {}]) expect(initialVideoConsent(v as unknown as boolean).eligible).toBe(false);
    expect(videoChoiceOffered(initialVideoConsent(false))).toBe(false);
    expect(videoChoiceOffered(initialVideoConsent(true))).toBe(true);
  });

  it('nothing an event carries can make a session eligible', () => {
    const s = videoConsentStep(initialVideoConsent(false), { t: 'choose', who: 'client', agree: true, eligible: true } as unknown as VideoConsentEvent);
    expect(s.eligible).toBe(false);
  });
});

describe('over every reachable state, video is on exactly when the door allowed it and both said yes', () => {
  it('every sequence of up to 6 events', () => {
    const events: VideoConsentEvent[] = [yes('client'), yes('coach'), no('client'), no('coach'), { t: 'gone', who: 'client' }, { t: 'gone', who: 'coach' }, { t: 'end' }];
    const walk = (s: VideoConsent, client: boolean, coach: boolean, depth: number) => {
      expect(s).toEqual({ eligible: true, client, coach });
      expect(videoAgreed(s)).toBe(client && coach);
      if (depth === 0) return;
      for (const e of events) {
        let c = client, k = coach;
        if (e.t === 'choose') { if (e.who === 'client') c = e.agree; else k = e.agree; }
        else if (e.t === 'gone') { if (e.who === 'client') c = false; else k = false; }
        else { c = false; k = false; }
        walk(videoConsentStep(s, e), c, k, depth - 1);
      }
    };
    walk(initialVideoConsent(true), false, false, 6);
  });

  it('an event that is not one of the three changes nothing', () => {
    const on = run(initialVideoConsent(true), [yes('client'), yes('coach')]);
    for (const e of [{ t: 'choose', who: 'nobody', agree: true }, { t: 'gone', who: 'both' }, { t: 'start' }, {}]) {
      expect(videoConsentStep(on, e as unknown as VideoConsentEvent)).toEqual(on);
    }
    // "agree" must be the boolean true to count as a yes
    expect(videoConsentStep(initialVideoConsent(true), { t: 'choose', who: 'coach', agree: 'yes' } as unknown as VideoConsentEvent).coach).toBe(false);
  });
});

describe('the state is visible to both', () => {
  it('each screen shows mine, theirs and whether video is on', () => {
    const s = run(initialVideoConsent(true), [yes('client')]);
    expect(videoStateLine(s, 'client')).toBe('Video: off · You: yes · Coach: no');
    expect(videoStateLine(s, 'coach')).toBe('Video: off · You: no · Client: yes');
    const on = videoConsentStep(s, yes('coach'));
    expect(videoStateLine(on, 'client')).toBe('Video: on · You: yes · Coach: yes');
    expect(videoStateLine(on, 'coach')).toBe('Video: on · You: yes · Client: yes');
  });

  it('the words are the short list the owner is asked to approve', () => {
    expect(VIDEO_WORDS).toEqual({
      on: 'Video: on', off: 'Video: off', agree: 'Turn on video', stop: 'Stop video',
      you: 'You', coach: 'Coach', client: 'Client', yes: 'yes', no: 'no',
      hint: 'Video starts when you both agree. Either of you can stop it at any time.',
      lobby: 'Video is off unless you both turn it on during the session.',
    });
  });
});

describe('on the wire', () => {
  it('a video message carries who is speaking and a yes or no, and nothing else', () => {
    expect(parseCtl(JSON.stringify({ t: 'video', role: 'coach', agree: true, eligible: true }))).toEqual({ t: 'video', role: 'coach', agree: true });
    expect(parseCtl({ t: 'video', role: 'client', agree: false })).toEqual({ t: 'video', role: 'client', agree: false });
    for (const bad of [{ t: 'video', role: 'coach' }, { t: 'video', role: 'coach', agree: 'yes' }, { t: 'video', role: 'admin', agree: true }, { t: 'video', agree: true }]) {
      expect(parseCtl(bad)).toBeNull();
    }
  });
});

// Owner, 2026-12-28: "Yes, I see each athlete's video on my board". These two titles used to read 'video consent: one
// coach and one client, never a group' and 'the state has exactly two voices, so it cannot describe a group session'.
// OLD -> NEW titles only; the assertions are unchanged. A group session now holds ONE of these states PER ATHLETE
// (lib/group-sessions/coach.ts), so what the two-voice shape guarantees is that one athlete's yes can never stand for
// another athlete's.
describe('video consent: one coach and one athlete per agreement (a group holds one per athlete)', () => {
  it('the state has exactly two voices, so one athlete\'s yes can never count for another athlete', () => {
    expect(Object.keys(initialVideoConsent(true)).sort()).toEqual(['client', 'coach', 'eligible']);
  });
  it('a yes from anyone who is not the coach or the client changes nothing', () => {
    const s = videoConsentStep(initialVideoConsent(true), { t: 'choose', who: 'coach', agree: true });
    for (const who of ['athlete2', 'group', 'everyone', '', null]) {
      const after = videoConsentStep(s, { t: 'choose', who: who as never, agree: true });
      expect(videoAgreed(after), String(who)).toBe(false);
      expect(after.client, String(who)).toBe(false);
    }
  });
});
